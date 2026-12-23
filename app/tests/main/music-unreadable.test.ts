import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import * as fs from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { listLocalTracks, resolveTrack } from '../../src/main/music'

vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof import('node:fs/promises')>()
  return {
    ...real,
    readdir: vi.fn(real.readdir),
    realpath: vi.fn(real.realpath),
    stat: vi.fn(real.stat)
  }
})

const failure = (code: string): Error => Object.assign(new Error(code), { code })
const titles = async (game: 'hsr' | 'zzz' = 'hsr'): Promise<string[]> =>
  (await listLocalTracks(dir, game)).map((t) => t.title)

let base: string
let dir: string
beforeEach(async () => {
  base = await fs.mkdtemp(join(tmpdir(), 'gh-unreadable-'))
  dir = join(base, 'music')
  await fs.mkdir(join(dir, 'hsr'), { recursive: true })
  await fs.writeFile(join(dir, 'hsr', 'a.mp3'), 'x')
  await fs.writeFile(join(dir, 'hsr', 'b.mp3'), 'x')
})
afterEach(async () => {
  await fs.rm(base, { recursive: true, force: true, maxRetries: 5 })
})

it.each(['EACCES', 'EPERM', 'EBUSY', 'EIO', 'ETIMEDOUT', 'EMFILE', 'UNKNOWN'])(
  'a folder that fails with %s is a failure, not an empty list',
  async (code) => {
    vi.mocked(fs.readdir).mockRejectedValueOnce(failure(code))
    await expect(titles()).rejects.toMatchObject({ code })
    expect(await titles()).toEqual(['a', 'b'])
  }
)

it.each(['ENOENT', 'ENOTDIR'])('a missing game folder (%s) is an empty list', async (code) => {
  expect(await titles()).toEqual(['a', 'b'])
  vi.mocked(fs.readdir).mockRejectedValueOnce(failure(code))
  expect(await titles('zzz')).toEqual([])
})

it('a music folder that was never there is an empty list', async () => {
  expect(await listLocalTracks(join(base, 'nope'), 'hsr')).toEqual([])
})

it('a music folder that was read before and is gone is a failure, for every game', async () => {
  expect(await titles()).toEqual(['a', 'b'])
  await fs.rename(dir, `${dir}-gone`)
  await expect(titles()).rejects.toMatchObject({ code: 'ENOENT' })
  await expect(titles('zzz')).rejects.toMatchObject({ code: 'ENOENT' })
  await fs.rename(`${dir}-gone`, dir)
  expect(await titles()).toEqual(['a', 'b'])
  expect(await titles('zzz')).toEqual([])
})

it('a base folder that cannot be checked is a failure', async () => {
  vi.mocked(fs.stat).mockRejectedValueOnce(failure('EIO'))
  await expect(titles('zzz')).rejects.toMatchObject({ code: 'EIO' })
})

it('a file that is busy while the list is made stays in it', async () => {
  vi.mocked(fs.stat).mockRejectedValueOnce(failure('EBUSY'))
  expect(await titles()).toEqual(['a', 'b'])
  vi.mocked(fs.stat).mockRejectedValueOnce(failure('EBUSY'))
  expect(await resolveTrack(dir, 'hsr/a.mp3')).toBeNull()
})

it('a drive that goes away while the files are checked is a failure', async () => {
  vi.mocked(fs.readdir).mockImplementationOnce((async () => {
    await fs.rename(dir, `${dir}-gone`)
    return ['a.mp3', 'b.mp3']
  }) as never)
  await expect(titles()).rejects.toMatchObject({ code: 'ENOENT' })
})
