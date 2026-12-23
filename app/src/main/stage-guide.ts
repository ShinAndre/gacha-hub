import type { z } from 'zod'
import type { Squad, SquadStep, StageDetail, StageIndex } from '../shared/guides'
import { SquadListSchema, SquadStepsSchema, StageDetailSchema } from '../shared/schemas'
import type { Cached, SourceErrorCode, SourceKind, SourceState } from '../shared/types'
import { readCache } from './cache'
import { HttpError, sourceErrorCode } from './http'

type Result<T> = { state: SourceState; data: T | null }

/** A copy more recent than this is not asked for again: levels never change and squads hardly in a day. */
const FRESH = 24 * 3_600_000

const LEVELS = { id: 'ak.stages', kind: 'stages', label: 'ArknightsGamedata' } as const
const SQUADS = { id: 'ak.squads', kind: 'squads', label: 'PRTS Copilot' } as const

export interface StageGuideDeps {
  cacheDir: string
  getText: (url: string) => Promise<string>
  writeCache: (c: Cached<unknown>) => Promise<void>
  /** null when the settings cannot be read */
  isDisabled: (providerId: string) => Promise<boolean | null>
  getIndex: () => Promise<StageIndex | undefined>
}

/** What the page of an Arknights stage asks for when it is opened. */
export function createStageGuide(deps: StageGuideDeps): {
  getStage: (stageId: string) => Promise<Result<StageDetail>>
  getSquads: (stageId: string) => Promise<Result<Squad[]>>
  getSquadSteps: (squadId: number) => Promise<Result<SquadStep[]>>
  forget: () => void
} {
  /** what the source answered since the last refresh; one that did not answer is asked again */
  const answers = new Map<string, Result<unknown>>()
  const inflight = new Map<string, Promise<Result<unknown>>>()

  const ask = <T>(
    source: { id: string; kind: SourceKind; label: string },
    providerId: string,
    schema: z.ZodType<T>,
    read: () => Promise<{ url: string; data: T }>
  ): Promise<Result<T>> => {
    const pending = inflight.get(providerId)
    if (pending) return pending as Promise<Result<T>>
    const base = { providerId, kind: source.kind, label: source.label }
    const fail = (error: string, errorCode?: SourceErrorCode): Result<T> => ({
      state: { ...base, state: 'error', error, ...(errorCode ? { errorCode } : {}) },
      data: null
    })
    const run = (async (): Promise<Result<T>> => {
      const disabled = await deps.isDisabled(source.id)
      if (disabled === null) return fail('The settings could not be read. Try again shortly.')
      if (disabled) return fail('Source disabled in Settings', 'disabled')
      const answered = answers.get(providerId)
      if (answered) return answered as Result<T>
      const cached = await readCache(deps.cacheDir, providerId, schema)
      const age = cached ? Date.now() - Date.parse(cached.fetchedAt) : NaN
      if (cached && age >= 0 && age < FRESH)
        return {
          state: { ...base, state: 'fresh', fetchedAt: cached.fetchedAt },
          data: cached.data
        }
      try {
        const { url, data } = await read()
        schema.parse(data)
        const fetchedAt = new Date().toISOString()
        await deps
          .writeCache({ providerId, sourceUrl: url, fetchedAt, data })
          .catch((e) => console.error(`${providerId} not saved in the cache`, e))
        const answer: Result<T> = { state: { ...base, state: 'fresh', fetchedAt }, data }
        answers.set(providerId, answer)
        return answer
      } catch (e) {
        console.error(`${providerId} not read`, e)
        const error = e instanceof Error ? e.message : String(e)
        const errorCode = sourceErrorCode(e)
        const answer: Result<T> = cached
          ? {
              state: { ...base, state: 'saved', fetchedAt: cached.fetchedAt, error, errorCode },
              data: cached.data
            }
          : fail(error, errorCode)
        if (errorCode !== 'unreachable') answers.set(providerId, answer)
        return answer
      }
    })().finally(() => inflight.delete(providerId))
    inflight.set(providerId, run)
    return run
  }

  const readJson = async (url: string): Promise<unknown> => {
    const text = await deps.getText(url)
    try {
      return JSON.parse(text)
    } catch {
      throw new HttpError(`invalid JSON from ${url}`, url, 200)
    }
  }
  /** Only the stages of the index: their ids become names of files and parts of addresses. */
  const findStage = async (
    id: unknown
  ): Promise<StageIndex['groups'][number]['stages'][number]> => {
    const stage = (await deps.getIndex())?.groups.flatMap((g) => g.stages).find((s) => s.id === id)
    if (!stage || !/^[\w-]+$/.test(stage.id)) throw new Error('Unknown stage.')
    return stage
  }

  return {
    getStage: async (stageId) => {
      const stage = await findStage(stageId)
      return ask(LEVELS, `ak.stage.${stage.id}`, StageDetailSchema, async () => {
        const { levelUrls } = await import('./providers/ak/stages')
        const { parseLevel } = await import('./providers/ak/parse-level')
        const places = levelUrls(stage.path)
        for (const [i, { url, standard }] of places.entries()) {
          try {
            const data = parseLevel(await readJson(url))
            return { url, data: standard ? { ...data, standard } : data }
          } catch (e) {
            if (sourceErrorCode(e) !== 'not-found' || i === places.length - 1) throw e
          }
        }
        throw new Error('Unknown stage.')
      })
    },
    getSquads: async (stageId) => {
      const stage = await findStage(stageId)
      return ask(SQUADS, `ak.squads.${stage.id}`, SquadListSchema, async () => {
        const { parseSquads, squadsUrl } = await import('./providers/ak/parse-squads')
        const url = squadsUrl(stage.id)
        return { url, data: parseSquads(await readJson(url), stage.id) }
      })
    },
    getSquadSteps: async (squadId) => {
      if (!Number.isSafeInteger(squadId) || squadId <= 0) throw new Error('Unknown squad.')
      return ask(SQUADS, `ak.squad.${squadId}`, SquadStepsSchema, async () => {
        const { parseSteps, squadUrl } = await import('./providers/ak/parse-squads')
        const url = squadUrl(squadId)
        return { url, data: parseSteps(await readJson(url)) }
      })
    },
    forget: () => answers.clear()
  }
}
