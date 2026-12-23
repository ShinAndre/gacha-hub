import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdir, mkdtemp, readdir, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ensureGameFolders, listLocalTracks, resolveTrack, serveTrack } from '../../src/main/music'
import { GAMES } from '../../src/shared/games'
import { chooseSource, OFFICIAL_PLAYLISTS } from '../../src/shared/music'

let base: string
let dir: string
beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), 'gh-music-'))
  dir = join(base, 'music')
  await mkdir(join(dir, 'hsr'), { recursive: true })
})
afterEach(async () => {
  await rm(base, { recursive: true, force: true, maxRetries: 5 })
})
const put = (rel: string, data = '0123456789'): Promise<void> => writeFile(join(dir, rel), data)

describe('listLocalTracks', () => {
  it('lists audio files only, sorted, with the file name as title', async () => {
    for (const f of ['b.mp3', 'a.flac', 'note.txt']) await put(`hsr/${f}`)
    const tracks = await listLocalTracks(dir, 'hsr')
    expect(tracks.map((t) => t.title)).toEqual(['a', 'b'])
    expect(tracks[0].url).toBe(`music://track?path=${encodeURIComponent('hsr/a.flac')}`)
  })
  it('knows every supported extension, in any case', async () => {
    for (const f of ['1.mp3', '2.FLAC', '3.ogg', '4.m4a', '5.wav', '6.exe', '7.mp4'])
      await put(`hsr/${f}`)
    expect((await listLocalTracks(dir, 'hsr')).map((t) => t.title)).toEqual([
      '1',
      '2',
      '3',
      '4',
      '5'
    ])
  })
  it('missing folder gives an empty list', async () => {
    expect(await listLocalTracks(dir, 'zzz')).toEqual([])
    expect(await listLocalTracks(join(base, 'nope'), 'hsr')).toEqual([])
  })
  it('skips directories named like audio files', async () => {
    await mkdir(join(dir, 'hsr', 'x.mp3'))
    expect(await listLocalTracks(dir, 'hsr')).toEqual([])
  })
  it('a listed url is served, also with special characters', async () => {
    await put('hsr/100% #1 & più.mp3')
    const [t] = await listLocalTracks(dir, 'hsr')
    expect((await serveTrack(dir, t.url, null)).status).toBe(200)
  })
})

describe('resolveTrack', () => {
  it('accepts a file inside the folder', async () => {
    await put('hsr/a.mp3')
    expect(await resolveTrack(dir, 'hsr/a.mp3')).toMatch(/a\.mp3$/)
  })
  it.each([
    ['parent', '../secret.mp3'],
    ['parent with backslashes', '..\\secret.mp3'],
    ['nested parent', 'hsr/../../secret.mp3'],
    ['parent that comes back inside', 'hsr/../hsr/a.mp3'],
    ['drive absolute', 'C:\\Windows\\a.mp3'],
    ['drive relative', 'C:a.mp3'],
    ['root', '/secret.mp3'],
    ['backslash root', '\\secret.mp3'],
    ['UNC', '\\\\server\\share\\a.mp3'],
    ['device path', '\\\\?\\C:\\a.mp3'],
    ['alternate data stream', 'hsr/a.mp3:hidden.mp3'],
    ['null byte', 'hsr/a.mp3\0.mp3'],
    ['empty', ''],
    ['not audio', 'hsr/note.txt'],
    ['trailing dot', 'hsr/note.txt.'],
    ['folder', 'hsr'],
    ['missing', 'hsr/missing.mp3']
  ])('rejects %s', async (_n, rel) => {
    await writeFile(join(base, 'secret.mp3'), 'x')
    await put('hsr/a.mp3')
    await put('hsr/note.txt')
    expect(await resolveTrack(dir, rel)).toBeNull()
  })
  it('rejects a sibling folder that shares the prefix', async () => {
    await mkdir(join(base, 'music-private'))
    await writeFile(join(base, 'music-private', 'a.mp3'), 'x')
    expect(await resolveTrack(dir, join(base, 'music-private', 'a.mp3'))).toBeNull()
  })
  it('rejects a junction that leads outside, and does not list it', async () => {
    const out = join(base, 'outside')
    await mkdir(out)
    await writeFile(join(out, 'a.mp3'), 'x')
    await symlink(out, join(dir, 'zzz'), 'junction')
    expect(await resolveTrack(dir, 'zzz/a.mp3')).toBeNull()
    expect(await listLocalTracks(dir, 'zzz')).toEqual([])
  })
  it('works when the music folder itself is a junction', async () => {
    await put('hsr/a.mp3')
    const link = join(base, 'link')
    await symlink(dir, link, 'junction')
    expect(await listLocalTracks(link, 'hsr')).toHaveLength(1)
  })
})

describe('serveTrack', () => {
  const url = 'music://track?path=hsr%2Fa.mp3'
  beforeEach(() => put('hsr/a.mp3'))
  const range = (r: string | null): Promise<Response> => serveTrack(dir, url, r)

  it('whole file', async () => {
    const r = await range(null)
    expect(r.status).toBe(200)
    expect(r.headers.get('accept-ranges')).toBe('bytes')
    expect(r.headers.get('content-type')).toBe('audio/mpeg')
    expect(r.headers.get('content-length')).toBe('10')
    expect(await r.text()).toBe('0123456789')
  })
  it.each([
    ['bytes=0-', '0123456789', 'bytes 0-9/10'],
    ['bytes=3-5', '345', 'bytes 3-5/10'],
    ['bytes=8-99', '89', 'bytes 8-9/10'],
    ['bytes=-3', '789', 'bytes 7-9/10']
  ])('%s', async (r, body, contentRange) => {
    const res = await range(r)
    expect(res.status).toBe(206)
    expect(res.headers.get('content-range')).toBe(contentRange)
    expect(res.headers.get('content-length')).toBe(String(body.length))
    expect(await res.text()).toBe(body)
  })
  it.each(['bytes=10-', 'bytes=-0', 'bytes=5-2'])('%s cannot be satisfied', async (r) => {
    const res = await range(r)
    expect(res.status).toBe(416)
    expect(res.headers.get('content-range')).toBe('bytes */10')
  })
  it('an unknown range form gives the whole file', async () => {
    expect((await range('lines=1-2')).status).toBe(200)
  })
  it('404 outside the folder, for other hosts and for bad urls', async () => {
    await writeFile(join(base, 'secret.mp3'), 'x')
    for (const u of [
      'music://track?path=..%2Fsecret.mp3',
      `music://track?path=${encodeURIComponent(join(base, 'secret.mp3'))}`,
      'music://other?path=hsr%2Fa.mp3',
      'music://track',
      'nope'
    ])
      expect((await serveTrack(dir, u, null)).status).toBe(404)
  })
  it('an empty file does not fail', async () => {
    await put('hsr/a.mp3', '')
    expect((await range(null)).status).toBe(200)
    expect((await range('bytes=0-')).status).toBe(416)
  })
})

describe('folders and playlists', () => {
  it('creates the missing game folders and keeps the files', async () => {
    await put('hsr/a.mp3')
    await ensureGameFolders(dir)
    expect((await readdir(dir)).sort()).toEqual(GAMES.map((g) => g.id).sort())
    expect(await listLocalTracks(dir, 'hsr')).toHaveLength(1)
  })
  it('Silver Palace has no official playlist, the other games do', () => {
    for (const g of GAMES) expect(OFFICIAL_PLAYLISTS[g.id] !== undefined).toBe(g.id !== 'sp')
  })
  it('chooseSource: saved if available, else local, else YouTube', () => {
    expect(chooseSource(undefined, { local: true, youtube: true })).toBe('local')
    expect(chooseSource(undefined, { local: false, youtube: true })).toBe('youtube')
    expect(chooseSource('youtube', { local: true, youtube: true })).toBe('youtube')
    expect(chooseSource('local', { local: false, youtube: true })).toBe('youtube')
    expect(chooseSource('youtube', { local: true, youtube: false })).toBe('local')
    expect(chooseSource('local', { local: false, youtube: false })).toBeNull()
  })
})
