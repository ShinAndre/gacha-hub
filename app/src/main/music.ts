import { createReadStream } from 'node:fs'
import { mkdir, readdir, realpath, stat } from 'node:fs/promises'
import { extname, join, parse, posix, relative, resolve, sep, win32 } from 'node:path'
import { Readable } from 'node:stream'
import { GAMES } from '../shared/games'
import type { LocalTrack } from '../shared/music'
import type { GameId } from '../shared/types'

const MIME: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.flac': 'audio/flac',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav'
}
const mimeOf = (file: string): string | undefined => MIME[extname(file).toLowerCase()]

/** Like `resolveTrack`, but errors of the file system come through. */
async function findTrack(dir: string, rel: string): Promise<string | null> {
  // The colon covers drive letters ("C:a.mp3") and alternate data streams.
  if (!rel || /[\0:]/.test(rel) || win32.isAbsolute(rel) || posix.isAbsolute(rel)) return null
  if (rel.split(/[\\/]/).includes('..') || !mimeOf(rel)) return null
  const root = await realpath(dir)
  const file = await realpath(resolve(root, rel))
  const inside = relative(root, file)
  if (!inside || win32.isAbsolute(inside) || inside.split(sep)[0] === '..' || !mimeOf(file))
    return null
  return (await stat(file)).isFile() ? file : null
}

/** Real path of an audio file inside `dir`; null for anything else, links that lead outside included. */
export async function resolveTrack(dir: string, rel: string): Promise<string | null> {
  return findTrack(dir, rel).catch(() => null)
}

const isMissing = (e: unknown): boolean =>
  ['ENOENT', 'ENOTDIR'].includes((e as NodeJS.ErrnoException).code ?? '')

/** Music folders found since the start of the app. */
const seenDirs = new Set<string>()
/** Throws when `dir` cannot be read. One that was there before and is now missing is a drive that went away. */
async function checkBase(dir: string, mustExist: boolean): Promise<void> {
  try {
    await stat(dir)
    seenDirs.add(dir)
  } catch (e) {
    if (!isMissing(e) || mustExist || seenDirs.has(dir)) throw e
  }
}

/**
 * Audio files of `<dir>/<game>/`, sorted by name. Throws when the folder is there but cannot be read;
 * with `mustExist` also when `dir` is missing.
 */
export async function listLocalTracks(
  dir: string,
  game: GameId,
  mustExist = false
): Promise<LocalTrack[]> {
  let names: string[]
  try {
    names = await readdir(join(dir, game))
  } catch (e) {
    if (!isMissing(e)) throw e
    await checkBase(dir, mustExist)
    return []
  }
  seenDirs.add(dir)
  let missing = false
  const playable = await Promise.all(
    names.map(async (n) => {
      try {
        return (await findTrack(dir, `${game}/${n}`)) !== null
      } catch (e) {
        // A file that is only busy stays in the list; `serveTrack` checks it again.
        if (!isMissing(e)) return true
        missing = true
        return false
      }
    })
  )
  if (missing) await checkBase(dir, mustExist)
  return names
    .filter((_, i) => playable[i])
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' }))
    .map((n) => ({
      title: parse(n).name,
      url: `music://track?path=${encodeURIComponent(`${game}/${n}`)}`
    }))
}

export async function ensureGameFolders(dir: string): Promise<void> {
  for (const g of GAMES) await mkdir(join(dir, g.id), { recursive: true })
}

/** First and last byte of a single range; 'whole' without a usable header, null when it cannot be satisfied. */
function parseRange(header: string | null, size: number): [number, number] | 'whole' | null {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header?.trim() ?? '')
  if (!m || (!m[1] && !m[2])) return 'whole'
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]))
  const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1
  return start <= end ? [start, end] : null
}

/** Answers `music://track?path=<relative path>`, with single ranges so that seeking works. */
export async function serveTrack(
  dir: string,
  url: string,
  rangeHeader: string | null
): Promise<Response> {
  const notFound = (): Response => new Response(null, { status: 404 })
  try {
    const u = new URL(url)
    if (u.protocol !== 'music:' || u.hostname !== 'track') return notFound()
    const file = await resolveTrack(dir, u.searchParams.get('path') ?? '')
    if (!file) return notFound()
    const { size } = await stat(file)
    const headers: Record<string, string> = {
      'content-type': mimeOf(file)!,
      'accept-ranges': 'bytes'
    }
    const range = parseRange(rangeHeader, size)
    if (!range)
      return new Response(null, {
        status: 416,
        headers: { ...headers, 'content-range': `bytes */${size}` }
      })
    if (range === 'whole' && size === 0)
      return new Response(null, { headers: { ...headers, 'content-length': '0' } })
    const [start, end] = range === 'whole' ? [0, size - 1] : range
    headers['content-length'] = String(end - start + 1)
    if (range !== 'whole') headers['content-range'] = `bytes ${start}-${end}/${size}`
    const body = Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream
    return new Response(body, { status: range === 'whole' ? 200 : 206, headers })
  } catch {
    return notFound()
  }
}

export function registerMusicProtocol(getDir: () => Promise<string>): void {
  // Electron imported lazily so the functions above stay testable in node.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { protocol } = require('electron') as typeof import('electron')
  protocol.handle('music', async (request) =>
    serveTrack(await getDir(), request.url, request.headers.get('range'))
  )
}
