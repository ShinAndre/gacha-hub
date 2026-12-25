import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { toImgUrl as sharedImgUrl } from '../../src/shared/imgUrl'
import { fetchBuffer, HttpError } from '../../src/main/http'
import {
  forgetImageFailures,
  isImage,
  resolveImage,
  prefetchImages,
  showImage,
  streamClip,
  toImgUrl
} from '../../src/main/images'

let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'img-'))
})
afterEach(() => {
  rmSync(dir, { recursive: true, force: true, maxRetries: 5 })
  vi.useRealTimers()
})

const png = Buffer.from('\x89PNG\r\n\x1a\n...', 'latin1')

describe('images', () => {
  it('an address that is no URL is refused once, with nothing left unhandled', async () => {
    const unhandled = vi.fn()
    process.on('unhandledRejection', unhandled)
    await expect((async () => showImage(dir, 'nope'))()).rejects.toThrow()
    await new Promise((r) => setTimeout(r, 20))
    process.off('unhandledRejection', unhandled)
    expect(unhandled).not.toHaveBeenCalled()
  })
  it('a picture asked for on screen while the prefetch looks for it on disk goes first', async () => {
    const asked: string[] = []
    let release: () => void = () => {}
    const gate = new Promise<void>((r) => (release = r))
    vi.stubGlobal('fetch', async (url: string) => {
      asked.push(new URL(url).pathname)
      await gate
      return new Response(new Uint8Array(png))
    })
    const at = (name: string): string => `https://hurry.test/${name}.png`
    const all: Promise<unknown>[] = [
      fetchBuffer(at('busy')),
      resolveImage(dir, at('advance'), fetchBuffer),
      resolveImage(dir, at('seen'), fetchBuffer)
    ]
    all.push(showImage(dir, at('seen')))
    await new Promise((r) => setTimeout(r, 100))
    release()
    await Promise.all(all)
    vi.unstubAllGlobals()
    expect(asked).toEqual(['/busy.png', '/seen.png', '/advance.png'])
  })
  it('downloads once', async () => {
    const fetchBuf = vi.fn(async () => png)
    const url = 'https://example.com/a.png'
    const [a, b] = await Promise.all([
      resolveImage(dir, url, fetchBuf),
      resolveImage(dir, url, fetchBuf)
    ])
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

  it('never asks img.game8.co, whose robots.txt answers 403', async () => {
    const fetchBuf = vi.fn(async () => png)
    await expect(resolveImage(dir, 'https://img.game8.co/1/a.png/show', fetchBuf)).rejects.toThrow(
      'not allowed'
    )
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
    [
      'AVIF among the compatible brands',
      Buffer.from('\0\0\0\x1cftypmif1\0\0\0\0mif1avifmiaf', 'latin1')
    ],
    ['SVG', Buffer.from('<?xml version="1.0"?>\n<svg xmlns="x"></svg>')]
  ])('recognises %s', (_name, data) => expect(isImage(data)).toBe(true))

  it.each([
    ['nothing', ''],
    ['a web page', '<!doctype html><html><svg></svg></html>'],
    ['JSON', '{"error":"x"}'],
    ['HEIC', '\0\0\0\x18ftypheic\0\0\0\0mif1heicmiaf']
  ])('does not take %s for an image', async (_name, body) => {
    expect(isImage(Buffer.from(body))).toBe(false)
    const url = 'https://example.com/a.png'
    await expect(resolveImage(dir, url, async () => Buffer.from(body))).rejects.toThrow(
      'not an image'
    )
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
    const fetchBuf = vi.fn(async (): Promise<Buffer> =>
      Promise.reject(new HttpError('HTTP 403', url, 403))
    )
    const ask = (): Promise<unknown> =>
      expect(resolveImage(dir, url, fetchBuf)).rejects.toThrow('HTTP 403')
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

  it('an image the server does not have is asked once a day, also after a restart', async () => {
    const url = 'https://example.com/missing.png'
    const fetchBuf = vi.fn(async (): Promise<Buffer> =>
      Promise.reject(new HttpError('HTTP 404', url, 404))
    )
    const restart = forgetImageFailures
    const progress = vi.fn()
    for (let i = 0; i < 3; i++) {
      expect(await prefetchImages(dir, [url], fetchBuf, progress)).toEqual({
        downloaded: 0,
        failed: 1
      })
      expect(progress).toHaveBeenLastCalledWith(1, 1)
      restart()
    }
    expect(fetchBuf).toHaveBeenCalledTimes(1)

    const note = join(dir, readdirSync(dir)[0])
    const yesterday = new Date(Date.now() - 25 * 3_600_000)
    utimesSync(note, yesterday, yesterday)
    const found = vi.fn(async () => png)
    expect((await resolveImage(dir, url, found)).fromCache).toBe(false)
    expect((await resolveImage(dir, url, found)).fromCache).toBe(true)
  })

  it('a failure without an answer from the server is asked again after half a minute', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const url = 'https://example.com/a.png'
    const fetchBuf = vi.fn(async (): Promise<Buffer> =>
      Promise.reject(new HttpError('timeout', url))
    )
    const ask = (): Promise<unknown> =>
      expect(resolveImage(dir, url, fetchBuf)).rejects.toThrow('timeout')
    await ask()
    vi.advanceTimersByTime(20_000)
    await ask()
    expect(fetchBuf).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(15_000)
    await ask()
    expect(fetchBuf).toHaveBeenCalledTimes(2)
  })

  it('an image that cannot be written is not downloaded again at once', async () => {
    const file = join(dir, 'file')
    writeFileSync(file, '')
    const fetchBuf = vi.fn(async () => png)
    for (let i = 0; i < 2; i++)
      await expect(resolveImage(file, 'https://example.com/a.png', fetchBuf)).rejects.toThrow()
    expect(fetchBuf).toHaveBeenCalledTimes(1)
  })

  it('prefetch leaves a host that does not answer, and tries it again next time', async () => {
    const down = Array.from({ length: 10 }, (_, i) => `https://down.test/${i}.png`)
    const up = Array.from({ length: 10 }, (_, i) => `https://up.test/${i}.png`)
    const fetchBuf = vi.fn(async (u: string): Promise<Buffer> => {
      if (u.includes('down')) throw new HttpError('network error', u)
      // answers in between: not a host that is down
      if (/[13579]\.png/.test(u)) throw new HttpError('HTTP 404', u, 404)
      return png
    })
    const progress = vi.fn()
    expect(await prefetchImages(dir, [...down, ...up], fetchBuf, progress)).toEqual({
      downloaded: 5,
      failed: 15
    })
    expect(fetchBuf.mock.calls.filter(([u]) => u.includes('down'))).toHaveLength(3)
    expect(progress).toHaveBeenLastCalledWith(20, 20)
    forgetImageFailures()
    fetchBuf.mockImplementation(async () => png)
    expect(await prefetchImages(dir, down, fetchBuf)).toEqual({ downloaded: 10, failed: 0 })
  })

  it('an animation of a skill comes as it arrives, only from the wiki, and is not saved', async () => {
    const url = 'https://act-upload.hoyoverse.com/a.gif'
    const fetched = vi.fn(async () => new Response('GIF89a'))
    vi.stubGlobal('fetch', fetched)
    const res = await streamClip(url)
    expect(res.headers.get('Content-Type')).toBe('image/gif')
    expect(await res.text()).toBe('GIF89a')
    await streamClip('https://hw-media-cdn-mingchao.kurogame.com/object/1/a.gif')
    expect(fetched).toHaveBeenCalledTimes(2)
    for (const other of [
      'http://a.hoyoverse.com/a.gif',
      'https://hoyoverse.com.test/a.gif',
      'https://a.kurogame.com/a.gif'
    ])
      await expect(streamClip(other)).rejects.toThrow('not an animation')
    expect(fetched).toHaveBeenCalledTimes(2)
    fetched.mockResolvedValue(new Response('no', { status: 404 }))
    await expect(streamClip(url)).rejects.toThrow('HTTP 404')
    vi.unstubAllGlobals()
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
