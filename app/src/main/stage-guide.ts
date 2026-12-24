import type { Squad, SquadStep, StageDetail, StageIndex } from '../shared/guides'
import { SquadListSchema, SquadStepsSchema, StageDetailSchema } from '../shared/schemas'
import { createAsker, type AskerDeps, type Result } from './ask-source'
import { HttpError, sourceErrorCode } from './http'

/** A copy more recent than this is not asked for again: levels never change and squads hardly in a day. */
const FRESH = 24 * 3_600_000

const LEVELS = { id: 'ak.stages', kind: 'stages', label: 'ArknightsGamedata' } as const
const SQUADS = { id: 'ak.squads', kind: 'squads', label: 'PRTS Copilot' } as const

export interface StageGuideDeps extends AskerDeps {
  getText: (url: string) => Promise<string>
  getIndex: () => Promise<StageIndex | undefined>
}

/** What the page of an Arknights stage asks for when it is opened. */
export function createStageGuide(deps: StageGuideDeps): {
  getStage: (stageId: string) => Promise<Result<StageDetail>>
  getSquads: (stageId: string) => Promise<Result<Squad[]>>
  getSquadSteps: (squadId: number) => Promise<Result<SquadStep[]>>
  forget: () => void
} {
  const { ask, forget } = createAsker({ ...deps, freshFor: FRESH })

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
    forget
  }
}
