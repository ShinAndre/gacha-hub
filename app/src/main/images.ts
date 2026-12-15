import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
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
    return Promise.reject(new Error(`URL immagine non valido: ${remote}`))
  }
  if (url.protocol !== 'https:') return Promise.reject(new Error(`solo https consentito: ${remote}`))

  const path = join(cacheDir, fileName(remote))
  if (existsSync(path)) return Promise.resolve({ path, fromCache: true })

  const key = path
  const pending = inflight.get(key)
  if (pending) return pending.then((r) => ({ ...r, fromCache: true }))

  const p = (async () => {
    const buf = await fetchBuf(remote)
    await mkdir(cacheDir, { recursive: true })
    const tmp = `${path}.${process.pid}.${Date.now()}.tmp`
    await writeFile(tmp, buf)
    await rename(tmp, path)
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
