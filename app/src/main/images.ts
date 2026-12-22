import { createHash } from 'node:crypto'
import { open } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { writeFileAtomic } from './files'
import { fetchBuffer } from './http'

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
  if (/^GIF8[79]a$/.test(bytes(0, 6)) || /^ftypavi[fs]$/.test(bytes(4, 12))) return true
  if (bytes(0, 4) === 'RIFF' && bytes(8, 12) === 'WEBP') return true
  const text = data.toString('utf8', 0, HEAD_BYTES)
  return /^\s*<(\?xml|!--|!doctype svg|svg)/i.test(text) && /<svg[\s>]/i.test(text)
}

async function isCached(path: string): Promise<boolean> {
  try {
    const file = await open(path)
    try {
      const { buffer, bytesRead } = await file.read(Buffer.alloc(HEAD_BYTES), 0, HEAD_BYTES, 0)
      return isImage(buffer.subarray(0, bytesRead))
    } finally {
      await file.close()
    }
  } catch {
    return false
  }
}

const FAILURE_MEMORY = 5 * 60_000
/** Failed downloads by path: a page asks for its images again at every render. */
const failures = new Map<string, { at: number; error: unknown }>()

/** A refresh tries the failed images again. */
export function forgetImageFailures(): void {
  failures.clear()
}

const inflight = new Map<string, Promise<{ path: string; fromCache: boolean }>>()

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
  if (url.protocol !== 'https:') return Promise.reject(new Error(`only https is allowed: ${remote}`))

  const path = join(cacheDir, fileName(remote))
  const key = path
  const pending = inflight.get(key)
  if (pending) return pending.then((r) => ({ ...r, fromCache: true }))

  const p = (async () => {
    if (await isCached(path)) return { path, fromCache: true }
    const failed = failures.get(path)
    if (failed && Date.now() - failed.at < FAILURE_MEMORY) throw failed.error
    let buf: Buffer
    try {
      buf = await fetchBuf(remote)
      if (!isImage(buf)) throw new Error(`not an image: ${remote}`)
    } catch (error) {
      failures.set(path, { at: Date.now(), error })
      throw error
    }
    failures.delete(path)
    await writeFileAtomic(path, buf)
    return { path, fromCache: false }
  })()
  inflight.set(key, p)
  const clear = (): void => {
    inflight.delete(key)
  }
  p.then(clear, clear)
  return p
}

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
      for (const r of list) {
        try {
          const res = await resolveImage(cacheDir, r, fetchBuf)
          if (!res.fromCache) downloaded++
        } catch {
          failed++
        }
        onProgress?.(++done, total)
      }
    })
  )
  return { downloaded, failed }
}

export function registerImageProtocol(cacheDir: string): void {
  // Electron imported lazily so the pure functions above stay testable in node.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { protocol, net } = require('electron') as typeof import('electron')
  protocol.handle('img', async (request) => {
    try {
      const src = new URL(request.url).searchParams.get('src')
      if (!src) return new Response(null, { status: 404 })
      const { path } = await resolveImage(cacheDir, src, fetchBuffer)
      return net.fetch(pathToFileURL(path).toString())
    } catch {
      return new Response(null, { status: 404 })
    }
  })
}
