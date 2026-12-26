import { createHash } from 'node:crypto'
import { open, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { isBlockedImage } from '../shared/imgUrl'
import { portraitUrl } from '../shared/portrait'
import type { Character } from '../shared/types'
import { isDiskStuck } from '../shared/disk'
import { CACHE_LIMIT, within, writeCacheFile } from './files'
import { fetchOnScreen, HttpError, hurry, isNetworkError, USER_AGENT } from './http'
import { bringImage } from './user-data'

export type FetchBuf = (url: string) => Promise<Buffer>

const EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'avif'])

function extOf(remote: string): string {
  const m = /\.([a-z0-9]+)$/i.exec(new URL(remote).pathname)
  const e = m?.[1].toLowerCase()
  return e && EXTS.has(e) ? e : 'img'
}

function fileName(remote: string): string {
  return `${createHash('sha1').update(remote).digest('hex')}.${extOf(remote)}`
}

export function toImgUrl(remote: string): string {
  return `img://cache/${fileName(remote)}?src=${encodeURIComponent(remote)}`
}

const HEAD_BYTES = 1024

/** Recognises an image by its first bytes: an error page sent with status 200 is not one. */
export function isImage(data: Buffer): boolean {
  const bytes = (from: number, to: number): string => data.toString('latin1', from, to)
  if (bytes(0, 8) === '\x89PNG\r\n\x1a\n' || bytes(0, 3) === '\xff\xd8\xff') return true
  if (/^GIF8[79]a$/.test(bytes(0, 6))) return true
  if (bytes(4, 8) === 'ftyp') {
    // main brand, version, compatible brands: AVIF files may name AVIF only among the last ones
    const brands = [bytes(8, 12)]
    for (let at = 16; at + 4 <= Math.min(data.readUInt32BE(0), data.length); at += 4)
      brands.push(bytes(at, at + 4))
    return brands.includes('avif') || brands.includes('avis')
  }
  if (bytes(0, 4) === 'RIFF' && bytes(8, 12) === 'WEBP') return true
  const text = data.toString('utf8', 0, HEAD_BYTES)
  return /^\s*<(\?xml|!--|!doctype svg|svg)/i.test(text) && /<svg[\s>]/i.test(text)
}

async function startOf(path: string): Promise<Buffer> {
  const file = await open(path)
  try {
    const { buffer, bytesRead } = await file.read(Buffer.alloc(HEAD_BYTES), 0, HEAD_BYTES, 0)
    return buffer.subarray(0, bytesRead)
  } finally {
    await file.close()
  }
}

/** Throws when the disk does not answer: a new download could not be saved either. */
async function isCached(path: string): Promise<boolean> {
  try {
    return isImage(await within(CACHE_LIMIT.ms, `${path} is still being read`, startOf(path)))
  } catch (e) {
    if (isDiskStuck(e)) throw e
    return false
  }
}

const FAILURE_MEMORY = 5 * 60_000
/** Offline, or the file could not be written: likely to pass soon. */
const SHORT_FAILURE_MEMORY = 30_000
/** Failed images by path: a page asks for its images again at every render. */
const failures = new Map<string, { at: number; error: unknown }>()

/** How long an image that the server does not have (404, 410) is left alone, also after a restart. */
const MISSING_MEMORY = 24 * 3_600_000
const missingNote = (path: string): string => `${path}.missing`

async function isKnownMissing(path: string): Promise<boolean> {
  try {
    return Math.abs(Date.now() - (await stat(missingNote(path))).mtimeMs) < MISSING_MEMORY
  } catch {
    return false
  }
}

/** A refresh tries the failed images again, except those that the server does not have. */
export function forgetImageFailures(): void {
  failures.clear()
}

const inflight = new Map<string, Promise<{ path: string; fromCache: boolean }>>()
/** Paths of the images in `inflight` that somebody is looking at. */
const onScreen = new Set<string>()

export function resolveImage(
  cacheDir: string,
  remote: string,
  fetchBuf: FetchBuf
): Promise<{ path: string; fromCache: boolean }> {
  let url: URL
  try {
    url = new URL(remote)
  } catch {
    return Promise.reject(new Error(`invalid image URL: ${remote}`))
  }
  if (url.protocol !== 'https:')
    return Promise.reject(new Error(`only https is allowed: ${remote}`))
  if (isBlockedImage(remote)) return Promise.reject(new Error(`image host not allowed: ${remote}`))

  const path = join(cacheDir, fileName(remote))
  const key = path
  const pending = inflight.get(key)
  if (pending) return pending.then((r) => ({ ...r, fromCache: true }))

  const p = (async () => {
    if (await isCached(path)) return { path, fromCache: true }
    if ((await bringImage(path)) && (await isCached(path))) return { path, fromCache: true }
    const failed = failures.get(path)
    if (failed) {
      const answered = failed.error instanceof HttpError && failed.error.status !== undefined
      if (Date.now() - failed.at < (answered ? FAILURE_MEMORY : SHORT_FAILURE_MEMORY))
        throw failed.error
    }
    if (await isKnownMissing(path))
      throw new HttpError(`HTTP 404 for ${remote} (asked less than a day ago)`, remote, 404)
    try {
      const buf = await (onScreen.has(path) ? fetchOnScreen : fetchBuf)(remote)
      if (!isImage(buf)) throw new HttpError(`not an image: ${remote}`, remote, 200)
      await writeCacheFile(path, buf)
    } catch (error) {
      failures.set(path, { at: Date.now(), error })
      if (error instanceof HttpError && (error.status === 404 || error.status === 410))
        await writeCacheFile(missingNote(path), '').catch(() => undefined)
      throw error
    }
    failures.delete(path)
    return { path, fromCache: false }
  })()
  inflight.set(key, p)
  const clear = (): void => {
    inflight.delete(key)
    onScreen.delete(path)
  }
  p.then(clear, clear)
  return p
}

/** An image of the page. One that is already being downloaded in advance, or looked for on disk, comes forward. */
export async function showImage(
  cacheDir: string,
  remote: string
): Promise<{ path: string; fromCache: boolean }> {
  // first: it throws for an address that is no URL
  const path = join(cacheDir, fileName(remote))
  const answer = resolveImage(cacheDir, remote, fetchOnScreen)
  if (inflight.has(path)) {
    onScreen.add(path)
    hurry(remote)
  }
  return answer
}

/** Images to download in advance: those of the lists first, then the large portraits, which weigh more. */
export function characterImageUrls(chars: Character[]): string[] {
  return [...new Set([...chars.flatMap((c) => [c.icon, c.art]), ...chars.map(portraitUrl)])].filter(
    (url) => /^https?:/.test(url)
  )
}

/** Network errors in a row after which a host is left alone until the next prefetch. */
const HOST_DOWN = 3

export async function prefetchImages(
  cacheDir: string,
  remotes: string[],
  fetchBuf: FetchBuf,
  onProgress?: (done: number, total: number) => void
): Promise<{ downloaded: number; failed: number }> {
  const unique = [...new Set(remotes)]
  const total = unique.length
  let done = 0
  let downloaded = 0
  let failed = 0
  // Group by host: hosts in parallel, sequential within a host.
  const byHost = new Map<string, string[]>()
  for (const r of unique) {
    let host = r
    try {
      host = new URL(r).host
    } catch {
      /* invalid URL fails below */
    }
    byHost.set(host, [...(byHost.get(host) ?? []), r])
  }
  await Promise.all(
    [...byHost.values()].map(async (list) => {
      let noAnswer = 0
      for (const [i, r] of list.entries()) {
        try {
          const res = await resolveImage(cacheDir, r, fetchBuf)
          if (!res.fromCache) {
            downloaded++
            noAnswer = 0
          }
        } catch (e) {
          failed++
          noAnswer = isNetworkError(e) ? noAnswer + 1 : 0
          const left = list.length - i - 1
          if (noAnswer === HOST_DOWN && left > 0) {
            failed += left
            done += left + 1
            onProgress?.(done, total)
            return
          }
        }
        onProgress?.(++done, total)
      }
    })
  )
  return { downloaded, failed }
}

const CLIP_ANSWER = 20_000

/**
 * An animation of a skill, straight from its source while it arrives: up to 21 MB each, so none is saved. Leaving it
 * stops the download.
 */
export async function streamClip(remote: string): Promise<Response> {
  const { protocol, hostname } = new URL(remote)
  if (
    protocol !== 'https:' ||
    !(hostname.endsWith('.hoyoverse.com') || hostname === 'hw-media-cdn-mingchao.kurogame.com')
  )
    throw new Error(`not an animation of the sources: ${remote}`)
  const controller = new AbortController()
  // only for the beginning of the answer: a slow line may take longer for the rest
  const timer = setTimeout(() => controller.abort(), CLIP_ANSWER)
  try {
    const res = await fetch(remote, {
      headers: { 'User-Agent': USER_AGENT },
      redirect: 'error',
      signal: controller.signal
    })
    if (!res.ok) {
      await res.body?.cancel()
      throw new HttpError(`HTTP ${res.status} for ${remote}`, remote, res.status)
    }
    return new Response(res.body, { headers: { 'Content-Type': 'image/gif' } })
  } finally {
    clearTimeout(timer)
  }
}

export function registerImageProtocol(cacheDir: string): void {
  // Electron imported lazily so the pure functions above stay testable in node.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { protocol, net } = require('electron') as typeof import('electron')
  protocol.handle('img', async (request) => {
    try {
      const { host, searchParams } = new URL(request.url)
      const src = searchParams.get('src')
      if (!src) return new Response(null, { status: 404 })
      if (host === 'clips') return await streamClip(src)
      const { path } = await showImage(cacheDir, src)
      return net.fetch(pathToFileURL(path).toString())
    } catch {
      return new Response(null, { status: 404 })
    }
  })
}
