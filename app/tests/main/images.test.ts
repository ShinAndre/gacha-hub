import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { toImgUrl as sharedImgUrl } from '../../src/shared/imgUrl'
import { resolveImage, prefetchImages, toImgUrl } from '../../src/main/images'

let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'img-'))
})
afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

const png = Buffer.from([1, 2, 3])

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
