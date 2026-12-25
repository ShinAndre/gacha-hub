import type { Hub } from '../preload'
import type { FromEngine, ToEngine } from './protocol'

const CHANNELS: Record<string, string> = {
  onSource: 'hub:source',
  onSourcesNotLoaded: 'hub:sourcesNotLoaded',
  onRefreshing: 'hub:refreshing',
  onCleared: 'hub:cleared',
  onImages: 'hub:images'
}

/** `window.hub` of the pages, answered by the worker. */
export function makeHub(worker: Pick<Worker, 'postMessage' | 'addEventListener'>): Hub {
  const waiting = new Map<number, { done: (v: unknown) => void; fail: (e: Error) => void }>()
  const listeners = new Map<string, Set<(...values: unknown[]) => void>>()
  let last = 0
  worker.addEventListener('message', ((e: MessageEvent<FromEngine>) => {
    const m = e.data
    if ('channel' in m) return listeners.get(m.channel)?.forEach((l) => l(...m.values))
    const asked = waiting.get(m.id)
    waiting.delete(m.id)
    if (m.error === undefined) asked?.done(m.value)
    else asked?.fail(new Error(m.error))
  }) as EventListener)

  const listen = (channel: string) => (cb: (...values: unknown[]) => void) => {
    const all = listeners.get(channel) ?? new Set()
    listeners.set(channel, all.add(cb))
    return () => void all.delete(cb)
  }
  const ask =
    (name: string) =>
    (...args: unknown[]) =>
      new Promise((done, fail) => {
        const id = ++last
        waiting.set(id, { done, fail })
        worker.postMessage({ id, name, args } as ToEngine)
      })
  const made = new Map<string, unknown>()
  return new Proxy({} as Hub, {
    get: (_, name) => {
      if (typeof name !== 'string') return undefined
      const known = made.get(name) ?? (CHANNELS[name] ? listen(CHANNELS[name]) : ask(name))
      made.set(name, known)
      return known
    }
  })
}
