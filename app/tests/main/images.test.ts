import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, readFileSync, rmSync, existsSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { toImgUrl as sharedImgUrl } from '../../src/shared/imgUrl'
import { forgetImageFailures, isImage, resolveImage, prefetchImages, toImgUrl } from '../../src/main/images'

let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'img-'))
})
afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
  vi.useRealTimers()
})

const png = Buffer.from('\x89PNG\r\n\x1a\n...', 'latin1')

describe('images', () => {
  it('downloads once', async () => {
    const fetchBuf = vi.fn(async () => png)
    const url = 'https://example.com/a.png'
    const [a, b] = await Promise.all([resolveImage(dir, url, fetchBuf), resolveImage(dir, url, fetchBuf)])
    expect(fetchBuf).toHaveBeenCalledTimes(1)
    expect(existsSync(a.path)).toBe(true)
    expect(a.path).toBe(b.path)
    const c = await resolveImage(dir, url, fetchBuf)
    expect(c.fromCache).toBe(true)
    expect(fetchBuf).toHaveBeenCalledTimes(1)
  })

  it('rejects non-https', async () => {
    const fetchBuf = vi.fn(async () => png)
    await expect(resolveImage(dir, 'http://example.com/a.png', fetchBuf)).rejects.toThrow()
    await expect(resolveImage(dir, 'file:///etc/passwd', fetchBuf)).rejects.toThrow()
    expect(fetchBuf).not.toHaveBeenCalled()
  })

  it('prefetch skips cached and survives failures', async () => {
    const ok = 'https://example.com/ok.png'
    const cached = 'https://example.com/cached.png'
    const bad = 'https://example.com/bad.png'
    const fetchBuf = vi.fn(async (u: string) => {
      if (u === bad) throw new Error('boom')
      return png
    })
    await resolveImage(dir, cached, fetchBuf)
    fetchBuf.mockClear()
    const progress = vi.fn()
    const r = await prefetchImages(dir, [cached, ok, bad], fetchBuf, progress)
    expect(r).toEqual({ downloaded: 1, failed: 1 })
    expect(fetchBuf).toHaveBeenCalledTimes(2)
    expect(progress).toHaveBeenLastCalledWith(3, 3)
  })

  it.each([
    ['PNG', png],
    ['JPEG', Buffer.from('\xff\xd8\xff\xe0', 'latin1')],
    ['GIF', Buffer.from('GIF89a')],
    ['WebP', Buffer.from('RIFF\x01\x02\x03\x04WEBPVP8 ', 'latin1')],
    ['AVIF', Buffer.from('\0\0\0\x20ftypavif', 'latin1')],
    ['SVG', Buffer.from('<?xml version="1.0"?>\n<svg xmlns="x"></svg>')]
  ])('recognises %s', (_name, data) => expect(isImage(data)).toBe(true))

  it.each([
    ['nothing', ''],
    ['a web page', '<!doctype html><html><svg></svg></html>'],
    ['JSON', '{"error":"x"}']
  ])('does not take %s for an image', async (_name, body) => {
    expect(isImage(Buffer.from(body))).toBe(false)
    const url = 'https://example.com/a.png'
    await expect(resolveImage(dir, url, async () => Buffer.from(body))).rejects.toThrow('not an image')
    forgetImageFailures()
    expect((await resolveImage(dir, url, async () => png)).fromCache).toBe(false)
  })

  it('downloads again a file that is not an image, left in the cache by an earlier version', async () => {
    const url = 'https://example.com/a.png'
    const { path } = await resolveImage(dir, url, async () => png)
    for (const bad of ['', '<html>']) {
      writeFileSync(path, bad)
      expect((await resolveImage(dir, url, async () => png)).fromCache).toBe(false)
      expect(readFileSync(path)).toEqual(png)
    }
  })

  it('a failed address is not asked again until some minutes have passed or a refresh', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const url = 'https://example.com/a.png'
    const fetchBuf = vi.fn(async (): Promise<Buffer> => Promise.reject(new Error('HTTP 404')))
    const ask = (): Promise<unknown> => expect(resolveImage(dir, url, fetchBuf)).rejects.toThrow('HTTP 404')
    await ask()
    await ask()
    expect(fetchBuf).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(6 * 60_000)
    await ask()
    expect(fetchBuf).toHaveBeenCalledTimes(2)
    forgetImageFailures()
    await ask()
    expect(fetchBuf).toHaveBeenCalledTimes(3)
  })

  it('toImgUrl format', () => {
    const u = toImgUrl('https://example.com/a.png')
    expect(u).toMatch(/^img:\/\/cache\/[0-9a-f]{40}\.png\?src=/)
    expect(u).toContain(encodeURIComponent('https://example.com/a.png'))
  })

  it('shared and main toImgUrl carry the same src param', () => {
    const r = 'https://example.com/a b.png'
    const src = (u: string): string | null => new URL(u).searchParams.get('src')
    expect(src(sharedImgUrl(r))).toBe(r)
    expect(src(sharedImgUrl(r))).toBe(src(toImgUrl(r)))
  })
})
