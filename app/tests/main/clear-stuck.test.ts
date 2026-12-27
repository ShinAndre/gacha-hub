import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { readCache, writeCache } from '../../src/main/cache'
import { CACHE_LIMIT, CLEAR_LIMITS, removeFolder, writeFileAtomic } from '../../src/main/files'
import { createHandlers } from '../../src/main/ipc'
import { RefusedError } from '../../src/main/providers/tier-label'
import type { Provider } from '../../src/main/providers/types'
import { runProvider } from '../../src/main/refresh'
import { resolveImage } from '../../src/main/images'
import { readRefusals, withRefusal, writeRefusals } from '../../src/main/refusals'
import { createVideoChecker } from '../../src/main/videos'
import { DISK_STUCK } from '../../src/shared/disk'

/** Files and folders whose operation waits until it is released. */
const stuck = vi.hoisted(() => new Map<string, Promise<void>>())
/** Files another program keeps open until a moment. */
const busyUntil = vi.hoisted(() => new Map<string, number>())
vi.mock('node:fs/promises', async (original) => {
  const fs = await original<typeof import('node:fs/promises')>()
  return {
    ...fs,
    open: async (path: string) => {
      await stuck.get(`read ${path}`)
      return fs.open(path)
    },
    readFile: async (path: string, ...rest: never[]) => {
      await stuck.get(`read ${path}`)
      return fs.readFile(path, ...rest)
    },
    rename: async (from: string, to: string) => {
      await stuck.get(to)
      if ((busyUntil.get(to) ?? 0) > Date.now())
        throw Object.assign(new Error('in use'), { code: 'EPERM' })
      return fs.rename(from, to)
    },
    rm: async (path: string, options?: Parameters<typeof fs.rm>[1]) => {
      await stuck.get(path)
      return fs.rm(path, options)
    }
  }
})

const block = (path: string): (() => void) => {
  let release: () => void = () => {}
  stuck.set(path, new Promise((r) => (release = r)))
  return () => {
    stuck.delete(path)
    release()
  }
}

let dir: string
const limits = { ...CLEAR_LIMITS }
const cacheLimit = CACHE_LIMIT.ms
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'gh-stuck-'))
  Object.assign(CLEAR_LIMITS, { writes: 250, removal: 250 })
  CACHE_LIMIT.ms = 600
})
afterEach(async () => {
  Object.assign(CLEAR_LIMITS, limits)
  CACHE_LIMIT.ms = cacheLimit
  vi.restoreAllMocks()
  await rm(dir, { recursive: true, force: true, maxRetries: 5 })
})

it('a write that never ends stops the removal with a clear error, and nothing is deleted', async () => {
  const folder = join(dir, 'data')
  const file = join(folder, 'new.json')
  await mkdir(folder)
  await writeFile(join(folder, 'old.json'), 'old')
  const release = block(file)
  const write = writeFileAtomic(file, 'new')
  await expect(removeFolder(folder)).rejects.toThrow(DISK_STUCK)
  // new files are saved again, and the late one does not start the abandoned removal
  await writeFileAtomic(join(folder, 'other.json'), 'other')
  release()
  await write
  await new Promise((r) => setTimeout(r, 20))
  expect((await readdir(folder)).sort()).toEqual(['new.json', 'old.json', 'other.json'])
  // a real removal: a busy computer may take more than the short limit of these tests
  Object.assign(CLEAR_LIMITS, limits)
  await removeFolder(folder)
  expect(existsSync(folder)).toBe(false)
})

it('while a removal hangs new files are refused, not deleted by it later', async () => {
  const folder = join(dir, 'images')
  await mkdir(folder)
  const release = block(folder)
  const removal = removeFolder(folder)
  const during = writeFileAtomic(join(folder, 'during.png'), 'x')
  await expect(removal).rejects.toThrow(DISK_STUCK)
  await expect(during).rejects.toThrow(DISK_STUCK)
  await expect(writeFileAtomic(join(folder, 'after.png'), 'x')).rejects.toThrow(DISK_STUCK)
  await expect(removeFolder(folder)).rejects.toThrow(DISK_STUCK)
  release()
  // the folder is gone a moment before the removal is over, and until then files are refused
  await vi.waitFor(() => writeFileAtomic(join(folder, 'later.png'), 'x'), 4000)
  expect(await readdir(folder)).toEqual(['later.png'])
})

it('"Clear cache" ends with the error and still clears the other folder', async () => {
  await mkdir(join(dir, 'images'))
  await mkdir(join(dir, 'data'))
  const h = createHandlers({ userData: dir, getWindow: () => null, providers: [] }, async () => {})
  const release = block(join(dir, 'data'))
  await expect(h.clearCache()).rejects.toThrow(DISK_STUCK)
  expect((await readdir(dir)).map((n) => basename(n))).not.toContain('images')
  release()
})

it('the facts about videos being saved do not hold it for ever either', async () => {
  CACHE_LIMIT.ms = 5000
  const release = block(join(dir, 'youtube.videos.json'))
  const videos = createVideoChecker(dir, async () => ({
    author_name: 'a',
    author_url: 'u',
    width: 2,
    height: 1
  }))
  const check = videos.check('aaaaaaaaaaa')
  await vi.waitFor(async () => expect((await readdir(dir)).join()).toContain('.tmp'))
  const remove = vi.fn()
  await expect(videos.clearing(remove)).rejects.toThrow(DISK_STUCK)
  expect(remove).not.toHaveBeenCalled()
  release()
  await check
})

const source = (
  fetch: () => Promise<unknown>,
  kind: 'tier' | 'codes' = 'codes'
): Provider<unknown> => ({
  id: 'hsr.x',
  game: 'hsr',
  kind,
  label: 'X',
  sourceUrl: 'https://x.test',
  schema: z.array(z.string()),
  fetch
})
const cached = (data: string[]): Parameters<typeof writeCache>[1] => ({
  providerId: 'hsr.x',
  sourceUrl: 'https://x.test',
  fetchedAt: '2026-12-01T00:00:00.000Z',
  data
})
const savedList = async (folder = dir): Promise<unknown> =>
  (await readCache(folder, 'hsr.x', z.array(z.string())))?.data

it('a cache write that hangs does not hold the refresh, and what was downloaded is shown', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const release = block(join(dir, 'hsr.x.json'))
  expect(
    await runProvider(
      source(async () => ['new']),
      dir
    )
  ).toMatchObject({ state: { state: 'fresh' }, data: ['new'] })
  release()
  await vi.waitFor(async () => expect(await savedList()).toEqual(['new']))
})

it('a late write never replaces a newer one', async () => {
  const release = block(join(dir, 'hsr.x.json'))
  await expect(writeCache(dir, cached(['first']))).rejects.toThrow(DISK_STUCK)
  await expect(writeCache(dir, cached(['second']))).rejects.toThrow(DISK_STUCK)
  await expect(writeCache(dir, cached(['third']))).rejects.toThrow(DISK_STUCK)
  release()
  await vi.waitFor(async () => expect(await savedList()).toEqual(['third']), 10_000)
  expect(await readdir(dir)).toEqual(['hsr.x.json'])
})

it('a file another program keeps open for a moment is still saved', async () => {
  const file = join(dir, 'settings.json')
  await writeFile(file, 'old')
  busyUntil.set(file, Date.now() + 500)
  await writeFileAtomic(file, 'new')
  expect(await readFile(file, 'utf8')).toBe('new')
  expect(await readdir(dir)).toEqual(['settings.json'])
})

it('"Clear cache" also waits for a write whose caller has given up', async () => {
  const folder = join(dir, 'data')
  const release = block(join(folder, 'hsr.x.json'))
  await expect(writeCache(folder, cached(['old']))).rejects.toThrow(DISK_STUCK)
  CLEAR_LIMITS.writes = 5000
  const removal = removeFolder(folder)
  setTimeout(release, 50)
  await removal
  await new Promise((r) => setTimeout(r, 30))
  expect(existsSync(folder)).toBe(false)
})

it('a saved copy that cannot be read holds neither this refresh nor the next', async () => {
  await mkdir(join(dir, 'data'))
  CACHE_LIMIT.ms = 5000
  const release = block(`read ${join(dir, 'data', 'hsr.x.json')}`)
  const fetch = vi.fn(async () => ['new'])
  const h = createHandlers(
    { userData: dir, getWindow: () => null, providers: [source(fetch)] },
    async () => {}
  )
  await h.refreshAll()
  await h.refreshAll()
  expect(fetch).toHaveBeenCalledTimes(2)
  release()
})

it('while a deletion hangs nothing is downloaded again; it is when the deletion ends', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  await mkdir(join(dir, 'data'))
  const fetch = vi.fn(async () => ['new'])
  const h = createHandlers(
    { userData: dir, getWindow: () => null, providers: [source(fetch)] },
    async () => {}
  )
  const release = block(join(dir, 'data'))
  await expect(h.clearCache()).rejects.toThrow(DISK_STUCK)
  await new Promise((r) => setTimeout(r, 50))
  expect(fetch).not.toHaveBeenCalled()
  release()
  await vi.waitFor(async () => expect(await savedList(join(dir, 'data'))).toEqual(['new']))
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('when several folders fail, the disk that does not answer is the reason given', async () => {
  const h = createHandlers({ userData: dir, getWindow: () => null, providers: [] }, async () => {})
  const release = block(join(dir, 'images'))
  stuck.set(join(dir, 'data'), Promise.reject(new Error('EBUSY')))
  await expect(h.clearCache()).rejects.toThrow(DISK_STUCK)
  stuck.delete(join(dir, 'data'))
  release()
})

it('facts about videos from before a failed clear are not written back', async () => {
  const answer = { author_name: 'a', author_url: 'u', width: 2, height: 1 }
  const videos = createVideoChecker(dir, async () => answer)
  await videos.check('aaaaaaaaaaa')
  await expect(videos.clearing(() => Promise.reject(new Error('EBUSY')))).rejects.toThrow('EBUSY')
  await videos.check('bbbbbbbbbbb')
  const file = await readFile(join(dir, 'youtube.videos.json'), 'utf8')
  expect(Object.keys((JSON.parse(file) as { data: object }).data)).toEqual(['bbbbbbbbbbb'])
})

it('a second "Clear cache" while one is at work starts no other removal', async () => {
  const h = createHandlers({ userData: dir, getWindow: () => null, providers: [] }, async () => {})
  const first = h.clearCache()
  expect(h.clearCache()).toBe(first)
  await first
  const next = h.clearCache()
  expect(next).not.toBe(first)
  await next
})

describe('a file that cannot be read in time is not a missing one', () => {
  const failing = async (): Promise<unknown> => {
    throw new RefusedError('lost characters')
  }
  const day = (n: number): Date => new Date(2026, 11, n, 12)

  it('the new list is shown and the saved copy stays', async () => {
    await writeCache(dir, cached(['a', 'b', 'c', 'd']))
    const release = block(`read ${join(dir, 'hsr.x.json')}`)
    const r = await runProvider(
      source(async () => ['a'], 'tier'),
      dir
    )
    expect(r).toMatchObject({ state: { state: 'fresh' }, data: ['a'] })
    release()
    expect(await savedList()).toEqual(['a', 'b', 'c', 'd'])
  })

  it('without the roster the list was read with fewer checks: the saved copy stays too', async () => {
    await writeCache(dir, cached(['a']))
    const release = block(`read ${join(dir, 'hsr.characters.json')}`)
    expect(
      await runProvider(
        source(async () => ['b'], 'tier'),
        dir
      )
    ).toMatchObject({ data: ['b'] })
    release()
    expect(await savedList()).toEqual(['a'])
  })

  it('the record of the refusals does not start again, and a good list is still saved', async () => {
    const record = withRefusal(withRefusal({ refusedOn: [], acceptedNotes: ['x'] }, day(1)), day(2))
    await writeRefusals(dir, 'hsr.x', record)
    const release = block(`read ${join(dir, 'hsr.x.refusals.json')}`)
    await runProvider(source(failing, 'tier'), dir, () => day(3))
    await runProvider(
      source(async () => ['new'], 'tier'),
      dir,
      () => day(3)
    )
    release()
    expect(await readRefusals(dir, 'hsr.x', day(3))).toEqual(record)
    expect(await savedList()).toEqual(['new'])
  })

  it('the verdicts about videos are read again later, together with the new ones', async () => {
    const answer = { author_name: 'a', author_url: 'u', width: 2, height: 1 }
    const getJson = vi.fn(async () => answer)
    let now = Date.parse('2026-12-24T12:00:00Z')
    await createVideoChecker(dir, getJson).check('aaaaaaaaaaa')
    const release = block(`read ${join(dir, 'youtube.videos.json')}`)
    const videos = createVideoChecker(dir, getJson, { now: () => now })
    expect((await videos.check('bbbbbbbbbbb')).facts).toBeTruthy()
    release()
    const ids = async (): Promise<string[]> =>
      Object.keys(
        (JSON.parse(await readFile(join(dir, 'youtube.videos.json'), 'utf8')) as { data: object })
          .data
      ).sort()
    expect(await ids()).toEqual(['aaaaaaaaaaa'])
    getJson.mockClear()
    now += 60_000
    // both known: the saved one and the one learnt meanwhile
    expect((await videos.check('aaaaaaaaaaa')).facts).toBeTruthy()
    expect((await videos.check('bbbbbbbbbbb')).facts).toBeTruthy()
    expect(getJson).not.toHaveBeenCalled()
    await videos.check('ccccccccccc')
    expect(await ids()).toEqual(['aaaaaaaaaaa', 'bbbbbbbbbbb', 'ccccccccccc'])
  })

  it('verdicts learnt while the file was stuck do not survive "Clear cache"', async () => {
    const getJson = vi.fn(async () => ({ author_name: 'a', author_url: 'u', width: 2, height: 1 }))
    const release = block(`read ${join(dir, 'youtube.videos.json')}`)
    const videos = createVideoChecker(dir, getJson)
    await videos.check('aaaaaaaaaaa')
    release()
    await videos.clearing(async () => {})
    await videos.check('aaaaaaaaaaa')
    expect(getJson).toHaveBeenCalledTimes(2)
  })

  it('an image ends with the error instead of waiting for ever, and is not downloaded for nothing', async () => {
    const name = `${createHash('sha1').update('https://x.test/i.png').digest('hex')}.png`
    const release = block(`read ${join(dir, name)}`)
    const download = vi.fn()
    await expect(resolveImage(dir, 'https://x.test/i.png', download)).rejects.toThrow(DISK_STUCK)
    expect(download).not.toHaveBeenCalled()
    release()
  })
})
