import { describe, expect, it, vi } from 'vitest'
import type { SourceState } from '../../src/shared/types'

const quiet = {
  onSourcesNotLoaded: () => () => {},
  getSourcesNotLoaded: async () => false,
  onRefreshing: () => () => {},
  onCleared: () => () => {},
  getRefreshing: async () => false,
  getWaitingForOldSettings: async () => false
}

describe('store snapshot', () => {
  it('initStore applies getSources snapshot', async () => {
    const st: SourceState = {
      providerId: 'p',
      kind: 'tier',
      label: 'P',
      state: 'fresh',
      fetchedAt: '2026-01-01'
    }
    vi.stubGlobal('window', {
      hub: {
        ...quiet,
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
    const older: SourceState = {
      providerId: 'p',
      kind: 'tier',
      label: 'P',
      state: 'fresh',
      fetchedAt: '2026-01-01'
    }
    const newer: SourceState = {
      providerId: 'p',
      kind: 'tier',
      label: 'P',
      state: 'error',
      error: 'offline'
    }
    let emit: (s: SourceState, data: unknown) => void = () => {}
    vi.stubGlobal('window', {
      hub: {
        ...quiet,
        onSource: (cb: typeof emit) => {
          emit = cb
          return () => {}
        },
        getSettings: async () => ({}),
        getSources: async () => [
          { state: older, data: 'old' },
          { state: { ...older, providerId: 'q' }, data: 'q' }
        ]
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
  it('are asked again until they arrive; after a few failures the file is named', async () => {
    vi.resetModules()
    vi.useFakeTimers()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const settings = { theme: 'jade' }
    const getSettings = vi.fn().mockRejectedValue(new Error('EISDIR'))
    const getSettingsFile = async (): Promise<string> => 'C:\\x\\settings.json'
    vi.stubGlobal('window', {
      hub: {
        ...quiet,
        onSource: () => () => {},
        getSources: async () => [],
        getSettings,
        getSettingsFile
      }
    })
    const { initStore, getState } = await import('../../src/renderer/src/store')
    const stop = initStore()
    await vi.advanceTimersByTimeAsync(100)
    expect(getState().unreadableSettings).toBeNull()
    await vi.advanceTimersByTimeAsync(5000)
    expect(getState().unreadableSettings).toBe('C:\\x\\settings.json')
    expect(getState().settings).toBeNull()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(getSettings.mock.calls.length).toBeGreaterThan(20)
    getSettings.mockResolvedValue(settings)
    await vi.advanceTimersByTimeAsync(3000)
    expect(getState()).toMatchObject({ settings, unreadableSettings: null })
    stop()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })
})
