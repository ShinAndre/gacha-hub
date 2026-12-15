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
})
