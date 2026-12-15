import { describe, expect, it, vi } from 'vitest'
import { openExternalChecked, safeEmit } from '../../src/main/ipc'

describe('openExternalChecked', () => {
  it('rejects file://', async () => {
    const open = vi.fn()
    await expect(openExternalChecked('file:///c:/x', open)).rejects.toThrow()
    expect(open).not.toHaveBeenCalled()
  })
  it('rejects http and garbage', async () => {
    const open = vi.fn()
    await expect(openExternalChecked('http://a.b', open)).rejects.toThrow()
    await expect(openExternalChecked('nope', open)).rejects.toThrow()
    expect(open).not.toHaveBeenCalled()
  })
  it('accepts https', async () => {
    const open = vi.fn().mockResolvedValue(undefined)
    await openExternalChecked('https://hsr.hoyoverse.com/gift?code=A', open)
    expect(open).toHaveBeenCalledWith('https://hsr.hoyoverse.com/gift?code=A')
  })
})

describe('safeEmit', () => {
  it('swallows send errors', () => {
    expect(() =>
      safeEmit(() => {
        throw new Error('Object has been destroyed')
      })
    ).not.toThrow()
  })
})

import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { z } from 'zod'
import { createHandlers } from '../../src/main/ipc'
import type { Provider } from '../../src/main/providers/types'

describe('handlers', () => {
  it('refreshAll is single-flight and snapshot is replayable', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'gh-ipc-'))
    let calls = 0
    const p: Provider<{ a: string[] }> = {
      id: 'x',
      game: 'hsr',
      kind: 'tier',
      label: 'X',
      sourceUrl: 'https://x.test',
      schema: z.object({ a: z.array(z.string()) }),
      fetch: async () => {
        calls++
        await new Promise((r) => setTimeout(r, 30))
        return { a: ['1'] }
      }
    }
    const h = createHandlers(
      { userData: dir, getWindow: () => null, providers: [p as Provider<unknown>] },
      async () => {}
    )
    const a = h.refreshAll()
    const b = h.refreshAll()
    expect(b).toBe(a)
    await a
    expect(calls).toBe(1)
    const snap = await h.getSources()
    expect(snap).toHaveLength(1)
    expect(snap[0].state.providerId).toBe('x')
    expect(snap[0].data).toEqual({ a: ['1'] })
    await h.refreshAll()
    expect(calls).toBe(2)
    await rm(dir, { recursive: true, force: true })
  })
  it('setSettings rejects invalid patch', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'gh-ipc-'))
    const h = createHandlers({ userData: dir, getWindow: () => null, providers: [] }, async () => {})
    await expect(h.setSettings({ theme: 'x' } as never)).rejects.toThrow()
    await rm(dir, { recursive: true, force: true })
  })
})
