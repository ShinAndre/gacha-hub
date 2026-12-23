import type { Handlers } from './ipc'

export interface Backend {
  /** The handlers, loaded at the first call. After a failure the next call tries again. */
  get: () => Promise<Handlers>
  /** Something was asked for, so settings may be waiting to be written. */
  used: () => boolean
  /** Downloads everything at the start, trying until the code can be loaded. */
  start: (retry?: number) => Promise<void>
}

/** The settings and the sources, loaded once `ready` resolves: reading that much code blocks the app. */
export function createBackend(ready: Promise<void>, load: () => Promise<Handlers>): Backend {
  let loading: Promise<Handlers> | null = null
  const get = (): Promise<Handlers> => {
    if (loading) return loading
    const attempt = ready.then(load)
    loading = attempt
    attempt.catch(() => {
      if (loading === attempt) loading = null
    })
    return attempt
  }
  return {
    get,
    used: () => loading !== null,
    start: async (retry = 2000) => {
      for (let first = true; ; first = false) {
        try {
          return await (await get()).startupRefresh()
        } catch (e) {
          if (first) console.error('the app could not be loaded, trying again', e)
          await new Promise((done) => setTimeout(done, retry))
        }
      }
    }
  }
}
