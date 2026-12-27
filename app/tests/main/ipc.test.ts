import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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

import { mkdir, mkdtemp, readFile, readdir, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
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
    await rm(dir, { recursive: true, force: true, maxRetries: 5 })
  })
  it('setSettings rejects invalid patch', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'gh-ipc-'))
    const h = createHandlers(
      { userData: dir, getWindow: () => null, providers: [] },
      async () => {}
    )
    await expect(h.setSettings({ theme: 'x' } as never)).rejects.toThrow()
    await rm(dir, { recursive: true, force: true, maxRetries: 5 })
  })
})

describe('image prefetch', () => {
  const chars = [
    {
      id: '1005',
      game: 'hsr',
      name: 'Kafka',
      rarity: 5,
      icon: 'https://x.test/i.png',
      art: 'https://x.test/a.png'
    }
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
    await rm(dir, { recursive: true, force: true, maxRetries: 5 })
  })

  it('prefetches on saved state (cached chars, fetch fails)', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'gh-ipc-'))
    const ok = createHandlers(
      {
        userData: dir,
        getWindow: () => null,
        providers: [mk('hsr.characters', chars)],
        fetchBuf: async () => png
      },
      async () => {}
    )
    await ok.refreshAll()
    await finished(ok)
    const fetched: string[] = []
    const h2 = createHandlers(
      {
        userData: dir,
        getWindow: () => null,
        providers: [mk('hsr.characters', null, true)],
        fetchBuf: async (u) => {
          fetched.push(u)
          return png
        }
      },
      async () => {}
    )
    await rm(join(dir, 'images'), { recursive: true, force: true, maxRetries: 5 })
    await h2.refreshAll()
    await finished(h2)
    expect((await h2.getSources())[0].state.state).toBe('saved')
    expect(fetched).toHaveLength(3)
    await rm(dir, { recursive: true, force: true, maxRetries: 5 })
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
    await rm(dir, { recursive: true, force: true, maxRetries: 5 })
  })

  it('prefetches every game that refreshes', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'gh-ipc-'))
    const zzz = ['a', 'b'].map((n) => ({
      id: n,
      game: 'zzz',
      name: n,
      rarity: 0,
      icon: `https://z.test/${n}.png`,
      art: `https://z.test/${n}-art.png`,
      portrait: 'https://x.test/shared.png'
    }))
    let release: () => void = () => {}
    const gate = new Promise<void>((r) => (release = r))
    const fetched: string[] = []
    const seen: { done: number; total: number }[] = []
    const send = (channel: string, value: { done: number; total: number }): void => {
      if (channel === 'hub:images') seen.push(value)
    }
    const h = createHandlers(
      {
        userData: dir,
        getWindow: () => ({ isDestroyed: () => false, webContents: { send } }) as never,
        providers: [
          mk('hsr.characters', chars),
          { ...mk('zzz.characters', zzz), game: 'zzz' },
          { ...mk('ak.characters', null, true), game: 'ak' }
        ],
        fetchBuf: async (u) => {
          fetched.push(u)
          await gate
          return png
        }
      },
      async () => {}
    )
    await h.refreshAll()
    expect(await h.getImageProgress()).toEqual({ done: 0, total: 8 })
    await h.refreshAll()
    expect(await h.getImageProgress()).toEqual({ done: 0, total: 8 })
    release()
    await vi.waitFor(async () => expect(await h.getImageProgress()).toEqual({ done: 8, total: 8 }))
    expect(new Set(fetched).size).toBe(8)
    expect(fetched).toHaveLength(8)
    expect(
      seen.every((p, i) => i === 0 || (p.done >= seen[i - 1].done && p.total >= seen[i - 1].total))
    ).toBe(true)
    await rm(dir, { recursive: true, force: true, maxRetries: 5 })
  })

  it('a game that arrives when the images of another are done adds to them', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'gh-ipc-'))
    const zzz = {
      ...mk('zzz.characters', [
        { ...chars[0], game: 'zzz', icon: 'https://z.test/i.png', art: 'https://z.test/a.png' }
      ]),
      game: 'zzz' as const
    }
    let arrive: () => void = () => {}
    const gate = new Promise<void>((r) => (arrive = r))
    const h = createHandlers(
      {
        userData: dir,
        getWindow: () => null,
        providers: [
          mk('hsr.characters', chars),
          { ...zzz, fetch: () => gate.then(() => zzz.fetch()) }
        ],
        fetchBuf: async () => png
      },
      async () => {}
    )
    const refresh = h.refreshAll()
    await finished(h)
    arrive()
    await refresh
    expect(await h.getImageProgress()).toMatchObject({ total: 5 })
    await vi.waitFor(async () => expect(await h.getImageProgress()).toEqual({ done: 5, total: 5 }))
    await rm(dir, { recursive: true, force: true, maxRetries: 5 })
  })

  describe('one game finished, another still downloading', () => {
    /** The files are real ones: they take their time when the computer is busy. */
    const SLOW_DISK = 4000
    const roster = (host: string): unknown[] =>
      [1, 2, 3].map((n) => ({
        ...chars[0],
        id: String(n),
        game: 'zzz',
        icon: `https://${host}/i${n}.png`,
        art: `https://${host}/a${n}.png`
      }))
    const setup = async (
      fetchBuf: (u: string) => Promise<Buffer>
    ): Promise<{
      dir: string
      h: ReturnType<typeof createHandlers>
      seen: ({ done: number; total: number } | null)[]
      release: () => void
    }> => {
      const dir = await mkdtemp(join(tmpdir(), 'gh-ipc-'))
      let release: () => void = () => {}
      const gate = new Promise<void>((r) => (release = r))
      const seen: ({ done: number; total: number } | null)[] = []
      const send = (channel: string, value: { done: number; total: number } | null): void => {
        if (channel === 'hub:images') seen.push(value)
      }
      const h = createHandlers(
        {
          userData: dir,
          getWindow: () => ({ isDestroyed: () => false, webContents: { send } }) as never,
          providers: [
            { ...mk('zzz.characters', roster('fast.test')), game: 'zzz' },
            { ...mk('ef.characters', roster('slow.test')), game: 'ef' }
          ],
          fetchBuf: async (u) => {
            // the first image of the slow game arrives, the others wait
            if (u.includes('slow') && !u.endsWith('i1.png')) await gate
            return fetchBuf(u)
          }
        },
        async () => {}
      )
      await h.refreshAll()
      await vi.waitFor(
        async () => expect(await h.getImageProgress()).toEqual({ done: 7, total: 12 }),
        SLOW_DISK
      )
      return { dir, h, seen, release }
    }
    const complete = async (dir: string, h: ReturnType<typeof createHandlers>): Promise<void> => {
      await vi.waitFor(async () => {
        const p = await h.getImageProgress()
        expect(p && p.done === p.total).toBe(true)
        expect(await readdir(join(dir, 'images'))).toHaveLength(12)
      }, SLOW_DISK)
    }

    it('"Clear cache" downloads the images of both again', async () => {
      const { dir, h, seen, release } = await setup(async () => png)
      await h.clearCache()
      await vi.waitFor(async () => expect(await h.getImageProgress()).toMatchObject({ total: 12 }))
      release()
      await complete(dir, h)
      expect(await h.getImageProgress()).toEqual({ done: 12, total: 12 })
      expect(seen.every((p) => !p || p.done <= p.total)).toBe(true)
      await rm(dir, { recursive: true, force: true, maxRetries: 5 })
    })

    it('a refresh tries the failed images of the finished game again', async () => {
      let offline = true
      const { dir, h, seen, release } = await setup(async (u) => {
        if (offline && u.includes('fast')) throw new Error('offline')
        return png
      })
      offline = false
      await h.refreshAll()
      await vi.waitFor(async () =>
        expect((await readdir(join(dir, 'images'))).length).toBeGreaterThanOrEqual(7)
      )
      release()
      await complete(dir, h)
      // the images gone over again are not counted twice
      expect(await h.getImageProgress()).toEqual({ done: 12, total: 12 })
      expect(
        seen.every((p, i) => p && p.done <= p.total && (i === 0 || p.done >= seen[i - 1]!.done))
      ).toBe(true)
      await rm(dir, { recursive: true, force: true, maxRetries: 5 })
    })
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
    await rm(dir, { recursive: true, force: true, maxRetries: 5 })
  })

  it('"Clear cache" during a refresh and its image download leaves both working', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'gh-ipc-'))
    const many = Array.from({ length: 30 }, (_, i) => ({
      ...chars[0],
      id: String(i),
      icon: `https://x.test/i${i}.png`,
      art: `https://x.test/a${i}.png`
    }))
    const other = Array.from({ length: 10 }, (_, i) => mk(`tier${i}`, [i]))
    const h = createHandlers(
      {
        userData: dir,
        getWindow: () => null,
        providers: [mk('hsr.characters', many), ...other],
        fetchBuf: async () => png
      },
      async () => {}
    )
    const refresh = h.refreshAll()
    await h.clearCache()
    await refresh
    for (let i = 0; i < 5; i++) await h.clearCache()
    await vi.waitFor(
      async () => expect(await h.getImageProgress()).toEqual({ done: 90, total: 90 }),
      // one write alone may take 5 s on a busy disk
      15_000
    )
    expect((await h.getSources()).map((s) => s.state.state)).toEqual(Array(11).fill('fresh'))
    // the first may have begun before the last "Clear cache", which then asks for another
    for (let i = 0; i < 2; i++) await h.refreshAll()
    expect((await h.getSources()).map((s) => s.state.state)).toEqual(Array(11).fill('fresh'))
    expect(await readdir(join(dir, 'data'))).toHaveLength(11)
    // the images of that refresh
    await vi.waitFor(
      async () => expect(await h.getImageProgress()).toEqual({ done: 90, total: 90 }),
      15_000
    )
    await rm(dir, { recursive: true, force: true, maxRetries: 5 })
  }, 20_000)

  it('does not prefetch when refresh fails', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'gh-ipc-'))
    const fetchBuf = vi.fn(async () => png)
    const h = createHandlers(
      {
        userData: dir,
        getWindow: () => null,
        providers: [mk('hsr.characters', null, true)],
        fetchBuf
      },
      async () => {}
    )
    await h.refreshAll()
    // the prefetch announces its total before the refresh ends
    expect(await h.getImageProgress()).toBeNull()
    expect(fetchBuf).not.toHaveBeenCalled()
    await rm(dir, { recursive: true, force: true, maxRetries: 5 })
  }, 45_000)
})

describe('setOwned', () => {
  it('changes one character and keeps the ones added meanwhile', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'gh-ipc-'))
    const h = createHandlers(
      { userData: dir, getWindow: () => null, providers: [] },
      async () => {}
    )
    await h.setSettings({ owned: { hsr: ['1'], zzz: ['z'] } })
    await Promise.all([
      h.setOwned('hsr', '2', true),
      h.setOwned('hsr', '3', true),
      h.setOwned('hsr', '1', false)
    ])
    expect((await h.setOwned('hsr', '3', true)).owned).toEqual({ hsr: ['2', '3'], zzz: ['z'] })
    await expect(h.setOwned('xx' as never, '1', true)).rejects.toThrow()
    await expect(h.setOwned('hsr', 5 as never, true)).rejects.toThrow()
    await rm(dir, { recursive: true, force: true, maxRetries: 5 })
  })
})

describe('setSource', () => {
  it('two switches flipped together are both kept', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'gh-ipc-'))
    const h = createHandlers(
      { userData: dir, getWindow: () => null, providers: [] },
      async () => {}
    )
    await Promise.all([h.setSource('a', false), h.setSource('b', false), h.setSource('b', false)])
    expect((await h.getSettings()).disabledProviders).toEqual(['a', 'b'])
    expect((await h.setSource('a', true)).disabledProviders).toEqual(['b'])
    await expect(h.setSource(5 as never, false)).rejects.toThrow()
    await rm(dir, { recursive: true, force: true, maxRetries: 5 })
  })
})

describe('data folder', () => {
  const make = (dir: string): ReturnType<typeof createHandlers> =>
    createHandlers({ userData: dir, getWindow: () => null, providers: [] }, async () => {})
  let dir: string
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'gh-ipc-'))
    await mkdir(join(dir, 'Cache', 'Cache_Data'), { recursive: true })
    await writeFile(join(dir, 'Cache', 'Cache_Data', 'data_0'), 'chromium')
    await writeFile(join(dir, 'Cache', 'other.json'), 'chromium')
  })
  afterEach(() => rm(dir, { recursive: true, force: true, maxRetries: 5 }))
  const old = (name: string): string => join(dir, 'Cache', name)
  const now = (name: string): string => join(dir, 'data', name)

  // On Windows the old "cache" folder and Chromium's "Cache" are the same one.
  it.runIf(process.platform === 'win32')(
    "takes our files out of Chromium's folder and leaves the rest",
    async () => {
      await writeFile(old('hsr.characters.json'), 'one')
      await writeFile(old('zzz.tier.x.json'), 'two')
      make(dir)
      expect((await readdir(join(dir, 'data'))).sort()).toEqual([
        'hsr.characters.json',
        'zzz.tier.x.json'
      ])
      expect((await readdir(join(dir, 'Cache'))).sort()).toEqual(['Cache_Data', 'other.json'])
      expect(await readFile(now('hsr.characters.json'), 'utf8')).toBe('one')
    }
  )

  it.runIf(process.platform === 'win32')(
    'goes on after an interruption and never puts an older file over a newer one',
    async () => {
      await mkdir(join(dir, 'data'))
      await writeFile(now('hsr.a.json'), 'moved')
      await writeFile(old('hsr.b.json'), 'left')
      await writeFile(old('hsr.c.json'), 'older')
      await utimes(old('hsr.c.json'), 1, 1)
      await writeFile(now('hsr.c.json'), 'newer')
      make(dir)
      const read = (): Promise<string[]> =>
        Promise.all(['a', 'b', 'c'].map((n) => readFile(now(`hsr.${n}.json`), 'utf8')))
      expect(await read()).toEqual(['moved', 'left', 'newer'])
      make(dir)
      expect(await read()).toEqual(['moved', 'left', 'newer'])
      expect((await readdir(join(dir, 'Cache'))).sort()).toEqual(['Cache_Data', 'other.json'])
    }
  )

  it('Clear cache removes data and images, never the folder of Chromium', async () => {
    const h = make(dir)
    for (const d of ['data', 'images']) {
      await mkdir(join(dir, d))
      await writeFile(join(dir, d, 'x'), 'x')
    }
    await h.clearCache()
    expect(await readdir(dir)).toEqual(['Cache'])
    expect((await readdir(join(dir, 'Cache'))).sort()).toEqual(['Cache_Data', 'other.json'])
  })

  it('keeps the answers about videos in it; Clear cache forgets them and still refreshes', async () => {
    const fetchJson = vi.fn(async () => ({
      author_name: 'a',
      author_url: 'https://www.youtube.com/@a',
      width: 200,
      height: 113
    }))
    const fetched = vi.fn(async () => ({}))
    const provider = {
      id: 'x',
      game: 'hsr',
      kind: 'tier',
      label: 'X',
      sourceUrl: 'https://x.test',
      schema: z.object({}),
      fetch: fetched
    }
    const h = createHandlers(
      {
        userData: dir,
        getWindow: () => null,
        providers: [provider as unknown as Provider<unknown>],
        fetchJson: fetchJson as never
      },
      async () => {}
    )
    const facts = { author: 'a', authorUrl: 'https://www.youtube.com/@a', short: false }
    expect(await h.checkVideo('AAAAAAAAAAA')).toEqual({ facts })
    expect(await readdir(join(dir, 'data'))).toEqual(['youtube.videos.json'])
    await h.checkVideo('AAAAAAAAAAA')
    expect(fetchJson).toHaveBeenCalledTimes(1)
    await h.clearCache()
    await vi.waitFor(async () => expect(await readdir(join(dir, 'data'))).toEqual(['x.json']))
    expect(fetched).toHaveBeenCalledTimes(1)
    expect(await h.checkVideo('AAAAAAAAAAA')).toEqual({ facts })
    expect(fetchJson).toHaveBeenCalledTimes(2)
  })

  it.runIf(process.platform === 'win32')(
    'Clear cache still removes the images when the data cannot be, then reports it',
    async () => {
      const h = make(dir)
      await mkdir(join(dir, 'data', 'sub'), { recursive: true })
      await mkdir(join(dir, 'images'))
      // a program running in a folder keeps Windows from removing it
      const p = spawn(
        'powershell.exe',
        ['-NoProfile', '-Command', "'in';[Console]::In.ReadLine()"],
        { cwd: join(dir, 'data', 'sub') }
      )
      const closed = new Promise((r) => p.on('close', r))
      await new Promise((r) => p.stdout.once('data', r))
      try {
        await expect(h.clearCache()).rejects.toThrow()
        expect(await readdir(dir)).not.toContain('images')
      } finally {
        p.stdin.end('\n')
        await closed
      }
    },
    20_000
  )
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
    await rm(dir, { recursive: true, force: true, maxRetries: 5 })
  })
})

describe('music', () => {
  const setup = async (
    over: Partial<Parameters<typeof createHandlers>[0]> = {}
  ): Promise<{ dir: string; h: ReturnType<typeof createHandlers> }> => {
    const dir = await mkdtemp(join(tmpdir(), 'gh-ipc-'))
    const h = createHandlers(
      {
        userData: dir,
        getWindow: () => null,
        providers: [],
        defaultMusicDir: join(dir, 'default'),
        ...over
      },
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
    await rm(dir, { recursive: true, force: true, maxRetries: 5 })
    await rm(picked, { recursive: true, force: true, maxRetries: 5 })
  })

  it('the renderer cannot set the folder through setSettings', async () => {
    const { dir, h } = await setup()
    await expect(h.setSettings({ music: { dir: 'C:\\' } } as never)).rejects.toThrow()
    expect((await h.setSettings({ music: { volume: 5 } })).music.volume).toBe(5)
    await rm(dir, { recursive: true, force: true, maxRetries: 5 })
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
    await rm(dir, { recursive: true, force: true, maxRetries: 5 })
  })

  it('a picked folder that is missing is an error, the default one is an empty list', async () => {
    const picked = join(tmpdir(), `gh-picked-${process.pid}-${Date.now()}`)
    const { dir, h } = await setup({ pickFolder: async () => picked })
    expect(await h.listTracks('hsr')).toEqual([])
    await h.chooseMusicDir()
    await expect(h.listTracks('hsr')).rejects.toMatchObject({ code: 'ENOENT' })
    await mkdir(picked)
    expect(await h.listTracks('hsr')).toEqual([])
    await rm(picked, { recursive: true, force: true, maxRetries: 5 })
    await rm(dir, { recursive: true, force: true, maxRetries: 5 })
  })

  it('listTracks accepts only known games', async () => {
    const { dir, h } = await setup()
    expect(await h.listTracks('../x' as never)).toEqual([])
    await rm(dir, { recursive: true, force: true, maxRetries: 5 })
  })
})

describe('startup refresh', () => {
  it('goes on trying until the settings can be read', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'gh-ipc-'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await mkdir(join(dir, 'settings.json'))
    const fetch = vi.fn(async () => 1)
    const p: Provider<unknown> = {
      id: 'x',
      game: 'hsr',
      kind: 'tier',
      label: 'X',
      sourceUrl: 'https://x.test',
      schema: z.any(),
      fetch
    }
    const h = createHandlers(
      { userData: dir, getWindow: () => null, providers: [p], settingsRetry: 20 },
      async () => {}
    )
    const done = h.startupRefresh()
    await new Promise((r) => setTimeout(r, 100))
    expect(fetch).not.toHaveBeenCalled()
    expect(console.error).toHaveBeenCalledTimes(1)
    await rm(join(dir, 'settings.json'), { recursive: true })
    await done
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(await h.getSettingsFile()).toBe(join(dir, 'settings.json'))
    vi.restoreAllMocks()
    await rm(dir, { recursive: true, force: true, maxRetries: 5 })
  })
})
