import { describe, expect, it, vi } from 'vitest'
import type { SourceState } from '../../src/shared/types'

describe('store snapshot', () => {
  it('initStore applies getSources snapshot', async () => {
    const st: SourceState = { providerId: 'p', kind: 'tier', label: 'P', state: 'fresh', fetchedAt: '2026-01-01' }
    vi.stubGlobal('window', {
      hub: {
        onSource: () => () => {},
        getSettings: async () => ({}),
        getSources: async () => [{ state: st, data: { z: 1 } }]
      }
    })
    const { initStore, getState } = await import('../../src/renderer/src/store')
    initStore()
    await new Promise((r) => setTimeout(r, 0))
    expect(getState().sources.p).toEqual(st)
    expect(getState().data.p).toEqual({ z: 1 })
  })
  it('a snapshot never replaces what arrived meanwhile, errors included', async () => {
    vi.resetModules()
    const older: SourceState = { providerId: 'p', kind: 'tier', label: 'P', state: 'fresh', fetchedAt: '2026-01-01' }
    const newer: SourceState = { providerId: 'p', kind: 'tier', label: 'P', state: 'error', error: 'offline' }
    let emit: (s: SourceState, data: unknown) => void = () => {}
    vi.stubGlobal('window', {
      hub: {
        onSource: (cb: typeof emit) => {
          emit = cb
          return () => {}
        },
        getSettings: async () => ({}),
        getSources: async () => [{ state: older, data: 'old' }, { state: { ...older, providerId: 'q' }, data: 'q' }]
      }
    })
    const { initStore, getState } = await import('../../src/renderer/src/store')
    initStore()
    emit(newer, null)
    await vi.waitFor(() => expect(getState().data.q).toBe('q'))
    expect(getState().sources.p).toEqual(newer)
    expect(getState().data.p).toBeUndefined()
  })
})

describe('settings that cannot be read at startup', () => {
  it('are asked again, then the sources are refreshed', async () => {
    vi.resetModules()
    vi.useFakeTimers()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const settings = { theme: 'jade' }
    const getSettings = vi.fn().mockRejectedValueOnce(new Error('EBUSY')).mockResolvedValue(settings)
    const refreshAll = vi.fn(async () => {})
    vi.stubGlobal('window', { hub: { onSource: () => () => {}, getSources: async () => [], getSettings, refreshAll } })
    const { initStore, getState } = await import('../../src/renderer/src/store')
    const stop = initStore()
    await vi.advanceTimersByTimeAsync(100)
    expect(getState().settings).toBeNull()
    await vi.advanceTimersByTimeAsync(5000)
    expect(getState().settings).toEqual(settings)
    expect(getSettings).toHaveBeenCalledTimes(2)
    expect(refreshAll).toHaveBeenCalledTimes(1)
    stop()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })
})
