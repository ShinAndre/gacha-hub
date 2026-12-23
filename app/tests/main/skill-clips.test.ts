import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { z } from 'zod'
import { createHandlers } from '../../src/main/ipc'
import type { Provider } from '../../src/main/providers/types'
import type { GameId } from '../../src/shared/types'

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'gh-clips-'))
})
afterEach(async () => {
  await rm(dir, { recursive: true, force: true, maxRetries: 5 })
})

const gifs = (game: GameId, count: number): string[] =>
  Array.from({ length: count }, (_, i) => `https://${game}.test/${i}.gif`)
const skills = (game: GameId, count: number): Provider<unknown> => ({
  id: `${game}.skills.hoyowiki`,
  game,
  kind: 'skills',
  label: 'HoYoWiki',
  sourceUrl: 'https://x.test',
  schema: z.any(),
  fetch: async () => ({
    source: 'HoYoWiki',
    entries: gifs(game, count).map((url) => ({
      name: url,
      url: '',
      skills: [{ name: 'a', type: '', text: '', icon: `${url}.png`, clips: [{ url }] }]
    }))
  })
})
const GIF = Buffer.from('GIF89a...', 'latin1')

it('downloads the animations of the chosen games after an update, in a folder that clearing the cache leaves', async () => {
  const fetched: string[] = []
  const told: unknown[] = []
  const send = (channel: string, value: unknown): void => {
    if (channel === 'hub:clips') told.push(value)
  }
  const h = createHandlers(
    {
      userData: dir,
      getWindow: () => ({ isDestroyed: () => false, webContents: { send } }) as never,
      providers: [skills('hsr', 3), skills('zzz', 2)],
      fetchBuf: async (url) => {
        fetched.push(url)
        if (url === gifs('hsr', 3)[2]) throw new Error('no')
        return GIF
      }
    },
    async () => {}
  )
  await h.refreshAll()
  await vi.waitFor(async () =>
    expect(await h.getClipProgress()).toEqual({ done: 3, total: 3, failed: 1 })
  )
  expect(told[0]).toEqual({ done: 0, total: 3, failed: 0 })
  // the icons first, also those of the game whose animations are not wanted
  expect(fetched.slice(0, 5).every((u) => u.endsWith('.png'))).toBe(true)
  expect(fetched.slice(5)).toEqual(gifs('hsr', 3))
  expect(await readdir(join(dir, 'animations'))).toHaveLength(2)

  await h.setSettings({ skillClips: ['hsr', 'zzz'] })
  await vi.waitFor(async () =>
    expect(await h.getClipProgress()).toEqual({ done: 5, total: 5, failed: 1 })
  )
  expect(await readdir(join(dir, 'animations'))).toHaveLength(4)

  await h.clearCache()
  expect(await readdir(join(dir, 'animations'))).toHaveLength(4)
  await h.setSettings({ skillClips: [] })
  await vi.waitFor(async () => expect(await h.getClipProgress()).toBeNull())
  await h.refreshAll()
})

it('switching a game off stops its download', async () => {
  let next: () => void = () => {}
  const fetched: string[] = []
  const h = createHandlers(
    {
      userData: dir,
      getWindow: () => null,
      providers: [skills('hsr', 4)],
      fetchBuf: async (url) => {
        if (url.endsWith('.png')) return GIF
        fetched.push(url)
        await new Promise<void>((r) => (next = r))
        return GIF
      }
    },
    async () => {}
  )
  await h.refreshAll()
  await vi.waitFor(() => expect(fetched).toHaveLength(1))
  await h.setSettings({ skillClips: [] })
  await vi.waitFor(async () => expect(await h.getClipProgress()).toBeNull())
  next()
  await new Promise((r) => setTimeout(r, 50))
  expect(fetched).toHaveLength(1)
})
