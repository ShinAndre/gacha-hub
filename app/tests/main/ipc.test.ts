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

import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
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

describe('image prefetch', () => {
  const chars = [
    { id: '1005', game: 'hsr', name: 'Kafka', rarity: 5, icon: 'https://x.test/i.png', art: 'https://x.test/a.png' }
  ]
  const mk = (id: string, data: unknown, fail = false): Provider<unknown> => ({
    id,
    game: 'hsr',
    kind: 'characters',
    label: 'C',
    sourceUrl: 'https://x.test',
    schema: z.any(),
    fetch: async () => {
      if (fail) throw new Error('boom')
      return data
    }
  })
  const png = Buffer.from('\x89PNG\r\n\x1a\n', 'latin1')
  const finished = (h: ReturnType<typeof createHandlers>): Promise<void> =>
    vi.waitFor(async () => expect(await h.getImageProgress()).toEqual({ done: 3, total: 3 }))

  it('prefetches after fresh hsr.characters, progress via snapshot', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'gh-ipc-'))
    const fetched: string[] = []
    const h = createHandlers(
      {
        userData: dir,
        getWindow: () => null,
        providers: [mk('hsr.characters', chars)],
        fetchBuf: async (u) => {
          fetched.push(u)
          return png
        }
      },
      async () => {}
    )
    expect(await h.getImageProgress()).toBeNull()
    await h.refreshAll()
    await finished(h)
    expect(fetched).toHaveLength(3)
    expect(fetched.some((u) => u.endsWith('image/character_portrait/1005.png'))).toBe(true)
    await rm(dir, { recursive: true, force: true })
  })

  it('prefetches on saved state (cached chars, fetch fails)', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'gh-ipc-'))
    const ok = createHandlers(
      { userData: dir, getWindow: () => null, providers: [mk('hsr.characters', chars)], fetchBuf: async () => png },
      async () => {}
    )
    await ok.refreshAll()
    await finished(ok)
    const fetched: string[] = []
    const h2 = createHandlers(
      { userData: dir, getWindow: () => null, providers: [mk('hsr.characters', null, true)], fetchBuf: async (u) => { fetched.push(u); return png } },
      async () => {}
    )
    await rm(join(dir, 'images'), { recursive: true, force: true })
    await h2.refreshAll()
    await finished(h2)
    expect((await h2.getSources())[0].state.state).toBe('saved')
    expect(fetched).toHaveLength(3)
    await rm(dir, { recursive: true, force: true })
  })

  it('overlapping trigger does not start a second loop or reset progress', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'gh-ipc-'))
    let release: () => void = () => {}
    const gate = new Promise<void>((r) => (release = r))
    let calls = 0
    const h = createHandlers(
      {
        userData: dir,
        getWindow: () => null,
        providers: [mk('hsr.characters', chars)],
        fetchBuf: async () => {
          calls++
          await gate
          return png
        }
      },
      async () => {}
    )
    await h.refreshAll()
    await vi.waitFor(() => expect(calls).toBeGreaterThan(0))
    await h.refreshAll()
    expect(await h.getImageProgress()).toEqual({ done: 0, total: 3 })
    release()
    await finished(h)
    expect(calls).toBe(3)
    await rm(dir, { recursive: true, force: true })
  })

  it('a refresh tries the failed images again', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'gh-ipc-'))
    const fetchBuf = vi.fn(async (): Promise<Buffer> => Promise.reject(new Error('offline')))
    const h = createHandlers(
      { userData: dir, getWindow: () => null, providers: [mk('hsr.characters', chars)], fetchBuf },
      async () => {}
    )
    await h.refreshAll()
    await finished(h)
    fetchBuf.mockResolvedValue(png)
    // the first prefetch closes just after its last progress
    await vi.waitFor(async () => {
      await h.refreshAll()
      expect(await readdir(join(dir, 'images'))).toHaveLength(3)
    })
    await rm(dir, { recursive: true, force: true })
  })

  it('"Clear cache" during a refresh and its image download leaves both working', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'gh-ipc-'))
    const many = Array.from({ length: 30 }, (_, i) => ({ ...chars[0], id: String(i), icon: `https://x.test/i${i}.png`, art: `https://x.test/a${i}.png` }))
    const other = Array.from({ length: 10 }, (_, i) => mk(`tier${i}`, [i]))
    const h = createHandlers(
      { userData: dir, getWindow: () => null, providers: [mk('hsr.characters', many), ...other], fetchBuf: async () => png },
      async () => {}
    )
    const refresh = h.refreshAll()
    await h.clearCache()
    await refresh
    for (let i = 0; i < 5; i++) await h.clearCache()
    await vi.waitFor(async () => expect(await h.getImageProgress()).toEqual({ done: 90, total: 90 }), 5000)
    expect((await h.getSources()).map((s) => s.state.state)).toEqual(Array(11).fill('fresh'))
    await h.clearCache()
    expect(await readdir(dir)).toEqual([])
    await rm(dir, { recursive: true, force: true })
  })

  it('does not prefetch when refresh fails', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'gh-ipc-'))
    const fetchBuf = vi.fn(async () => png)
    const h = createHandlers(
      { userData: dir, getWindow: () => null, providers: [mk('hsr.characters', null, true)], fetchBuf },
      async () => {}
    )
    await h.refreshAll()
    // the prefetch announces its total before the refresh ends
    expect(await h.getImageProgress()).toBeNull()
    expect(fetchBuf).not.toHaveBeenCalled()
    await rm(dir, { recursive: true, force: true })
  })
})

describe('setOwned', () => {
  it('changes one character and keeps the ones added meanwhile', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'gh-ipc-'))
    const h = createHandlers({ userData: dir, getWindow: () => null, providers: [] }, async () => {})
    await h.setSettings({ owned: { hsr: ['1'], zzz: ['z'] } })
    await Promise.all([h.setOwned('hsr', '2', true), h.setOwned('hsr', '3', true), h.setOwned('hsr', '1', false)])
    expect((await h.setOwned('hsr', '3', true)).owned).toEqual({ hsr: ['2', '3'], zzz: ['z'] })
    await expect(h.setOwned('xx' as never, '1', true)).rejects.toThrow()
    await expect(h.setOwned('hsr', 5 as never, true)).rejects.toThrow()
    await rm(dir, { recursive: true, force: true })
  })
})

describe('disabled sources', () => {
  it('getBuild and linkAccount refuse without network when disabled', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'gh-ipc-'))
    const fetchText = vi.fn()
    const fetchJson = vi.fn()
    const h = createHandlers(
      { userData: dir, getWindow: () => null, providers: [], fetchText, fetchJson },
      async () => {}
    )
    await h.setSettings({ disabledProviders: ['hsr.buildindex.game8', 'hsr.account'] })
    const b = await h.getBuild('hsr', '1001')
    expect(b.state.state).toBe('error')
    expect(b.state.error).toBe('Source disabled in Settings')
    const a = await h.linkAccount('hsr', '800000000')
    expect(a.state.error).toBe('Source disabled in Settings')
    expect(fetchText).not.toHaveBeenCalled()
    expect(fetchJson).not.toHaveBeenCalled()
    await rm(dir, { recursive: true, force: true })
  })
})

describe('music', () => {
  const setup = async (
    over: Partial<Parameters<typeof createHandlers>[0]> = {}
  ): Promise<{ dir: string; h: ReturnType<typeof createHandlers> }> => {
    const dir = await mkdtemp(join(tmpdir(), 'gh-ipc-'))
    const h = createHandlers(
      { userData: dir, getWindow: () => null, providers: [], defaultMusicDir: join(dir, 'default'), ...over },
      async () => {}
    )
    return { dir, h }
  }

  it('uses the default folder until another one is chosen in the dialog', async () => {
    const picked = await mkdtemp(join(tmpdir(), 'gh-pick-'))
    const pickFolder = vi.fn(async (): Promise<string | null> => null)
    const { dir, h } = await setup({ pickFolder })
    expect(await h.getMusicDir()).toBe(join(dir, 'default'))
    await h.chooseMusicDir()
    expect(await h.getMusicDir()).toBe(join(dir, 'default'))
    pickFolder.mockResolvedValue(picked)
    expect((await h.chooseMusicDir()).music.dir).toBe(picked)
    expect(pickFolder).toHaveBeenLastCalledWith(join(dir, 'default'))
    expect(await h.getMusicDir()).toBe(picked)
    await rm(dir, { recursive: true, force: true })
    await rm(picked, { recursive: true, force: true })
  })

  it('the renderer cannot set the folder through setSettings', async () => {
    const { dir, h } = await setup()
    await expect(h.setSettings({ music: { dir: 'C:\\' } } as never)).rejects.toThrow()
    expect((await h.setSettings({ music: { volume: 5 } })).music.volume).toBe(5)
    await rm(dir, { recursive: true, force: true })
  })

  it('openMusicDir creates the game folders, then opens the folder', async () => {
    const openPath = vi.fn(async () => '')
    const { dir, h } = await setup({ openPath })
    await h.openMusicDir()
    expect(openPath).toHaveBeenCalledWith(join(dir, 'default'))
    await writeFile(join(dir, 'default', 'zzz', 'a.wav'), 'x')
    expect((await h.listTracks('zzz')).map((t) => t.title)).toEqual(['a'])
    openPath.mockResolvedValue('cannot open')
    await expect(h.openMusicDir()).rejects.toThrow('cannot open')
    await rm(dir, { recursive: true, force: true })
  })

  it('a picked folder that is missing is an error, the default one is an empty list', async () => {
    const picked = join(tmpdir(), `gh-picked-${process.pid}-${Date.now()}`)
    const { dir, h } = await setup({ pickFolder: async () => picked })
    expect(await h.listTracks('hsr')).toEqual([])
    await h.chooseMusicDir()
    await expect(h.listTracks('hsr')).rejects.toMatchObject({ code: 'ENOENT' })
    await mkdir(picked)
    expect(await h.listTracks('hsr')).toEqual([])
    await rm(picked, { recursive: true, force: true })
    await rm(dir, { recursive: true, force: true })
  })

  it('listTracks accepts only known games', async () => {
    const { dir, h } = await setup()
    expect(await h.listTracks('../x' as never)).toEqual([])
    await rm(dir, { recursive: true, force: true })
  })
})
