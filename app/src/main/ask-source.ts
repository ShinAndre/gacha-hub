import type { z } from 'zod'
import type { Cached, SourceErrorCode, SourceKind, SourceState } from '../shared/types'
import { readCache } from './cache'
import { sourceErrorCode } from './http'

export type Result<T> = { state: SourceState; data: T | null }

export interface AskerDeps {
  cacheDir: string
  writeCache: (c: Cached<unknown>) => Promise<void>
  /** null when the settings cannot be read */
  isDisabled: (providerId: string) => Promise<boolean | null>
}

/**
 * Asks the sources for what a page needs only when it is opened. A copy more recent than `freshFor` is not asked for
 * again.
 */
export function createAsker(deps: AskerDeps & { freshFor: number }): {
  ask: <T>(
    source: { id: string; kind: SourceKind; label: string },
    providerId: string,
    schema: z.ZodType<T>,
    read: () => Promise<{ url: string; data: T }>
  ) => Promise<Result<T>>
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
      if (cached && age >= 0 && age < deps.freshFor)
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

  return { ask, forget: () => answers.clear() }
}
