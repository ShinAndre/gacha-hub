import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  fetchBuffer,
  fetchJson,
  fetchOnScreen,
  fetchText,
  hurry,
  HttpError
} from '../../src/main/http'

const ok = (body: string): Response => new Response(body, { status: 200 })

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('http', () => {
  it('sends user agent', async () => {
    const fetchMock = vi.fn().mockResolvedValue(ok('hi'))
    vi.stubGlobal('fetch', fetchMock)
    expect(await fetchText('https://a.test/x')).toBe('hi')
    const init = fetchMock.mock.calls[0][1] as RequestInit
    expect(new Headers(init.headers).get('User-Agent')).toBe('GachaHub/0.1 (personal use)')
  })

  it('retries twice then throws HttpError', async () => {
    const fetchMock = vi.fn().mockImplementation(async () => new Response('', { status: 503 }))
    vi.stubGlobal('fetch', fetchMock)
    const err = await fetchText('https://a.test/x').catch((e) => e)
    expect(err).toBeInstanceOf(HttpError)
    expect(err.status).toBe(503)
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('does not retry on 4xx', async () => {
    const fetchMock = vi.fn().mockImplementation(async () => new Response('', { status: 404 }))
    vi.stubGlobal('fetch', fetchMock)
    const err = await fetchText('https://a.test/x').catch((e) => e)
    expect(err).toBeInstanceOf(HttpError)
    expect(err.status).toBe(404)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('times out', async () => {
    const fetchMock = vi.fn().mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_res, rej) => {
          init.signal?.addEventListener('abort', () =>
            rej(new DOMException('aborted', 'AbortError'))
          )
        })
    )
    vi.stubGlobal('fetch', fetchMock)
    const err = await fetchText('https://a.test/x', { timeoutMs: 50, retries: 0 }).catch((e) => e)
    expect(err).toBeInstanceOf(HttpError)
    expect(err.message).toContain('timeout')
  })

  it('times out while reading body', async () => {
    const fetchMock = vi.fn().mockImplementation(async (_url: string, init: RequestInit) => {
      const body = new ReadableStream({
        start(controller) {
          init.signal?.addEventListener('abort', () =>
            controller.error(new DOMException('aborted', 'AbortError'))
          )
        }
      })
      return new Response(body, { status: 200 })
    })
    vi.stubGlobal('fetch', fetchMock)
    const err = await fetchText('https://a.test/x', { timeoutMs: 50, retries: 0 }).catch((e) => e)
    expect(err).toBeInstanceOf(HttpError)
    expect(err.message).toContain('timeout')
  })

  it('serializes per host', async () => {
    let active = 0
    let maxActive = 0
    const fetchMock = vi.fn().mockImplementation(async () => {
      active++
      maxActive = Math.max(maxActive, active)
      await new Promise((r) => setTimeout(r, 20))
      active--
      return ok('x')
    })
    vi.stubGlobal('fetch', fetchMock)
    await Promise.all([fetchText('https://a.test/1'), fetchText('https://a.test/2')])
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(maxActive).toBe(1)
  })

  it('a slow host of pictures gets four requests at a time, and no more', async () => {
    let active = 0
    let max = 0
    const fetchMock = vi.fn().mockImplementation(async () => {
      max = Math.max(max, ++active)
      await new Promise((r) => setTimeout(r, 10))
      active--
      return ok('x')
    })
    vi.stubGlobal('fetch', fetchMock)
    const all = Array.from({ length: 11 }, (_, i) =>
      fetchOnScreen(`https://static.atlasacademy.io/${i}`)
    )
    await Promise.all(all)
    expect(max).toBe(4)
    expect(fetchMock).toHaveBeenCalledTimes(11)
  })

  it('different hosts go in parallel', async () => {
    const started: string[] = []
    let release: () => void = () => {}
    const gate = new Promise<void>((r) => (release = r))
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        started.push(url)
        await gate
        return ok('x')
      })
    )
    const both = Promise.all([fetchText('https://a.test/1'), fetchText('https://b.test/1')])
    await vi.waitFor(() => expect(started).toHaveLength(2))
    release()
    expect(await both).toEqual(['x', 'x'])
  })

  it('a request that timed out is tried again', async () => {
    const fetchMock = vi
      .fn()
      .mockImplementationOnce(
        (_url: string, init: RequestInit) =>
          new Promise((_res, rej) =>
            init.signal?.addEventListener('abort', () => rej(new Error('aborted')))
          )
      )
      .mockResolvedValue(ok('second'))
    vi.stubGlobal('fetch', fetchMock)
    expect(await fetchText('https://a.test/x', { timeoutMs: 20, retries: 1 })).toBe('second')
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('fetchBuffer keeps the bytes', async () => {
    const bytes = Buffer.from([0, 255, 137, 80, 13, 10])
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(bytes))
    )
    const got = await fetchBuffer('https://a.test/x')
    expect(Buffer.isBuffer(got)).toBe(true)
    expect(got).toEqual(bytes)
  })
})

describe('order of the requests waiting for a host', () => {
  /** Runs `ask` while a first request keeps the host busy; the paths in the order they were asked. */
  async function order(
    ask: () => Promise<unknown>[] | Promise<Promise<unknown>[]>
  ): Promise<string[]> {
    const asked: string[] = []
    let release: () => void = () => {}
    const gate = new Promise<void>((r) => (release = r))
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        asked.push(new URL(url).pathname.slice(1))
        await gate
        return url.endsWith('fails') ? new Response('', { status: 404 }) : ok('x')
      })
    )
    const busy = fetchBuffer('https://a.test/busy')
    const all = await ask()
    release()
    await Promise.allSettled([busy, ...all])
    return asked
  }
  const later = (): Promise<void> => new Promise((r) => setTimeout(r, 150))
  const at = (name: string): string => `https://a.test/${name}`

  it('what is on screen goes before what is downloaded in advance, top to bottom', async () => {
    expect(
      await order(() => [
        fetchBuffer(at('advance')),
        fetchOnScreen(at('top')),
        fetchOnScreen(at('fails')),
        fetchOnScreen(at('bottom'))
      ])
    ).toEqual(['busy', 'top', 'fails', 'bottom', 'advance'])
  })

  it('the page opened last goes before the one left', async () => {
    expect(
      await order(async () => {
        const list = [fetchOnScreen(at('list1')), fetchOnScreen(at('list2'))]
        await later()
        return [...list, fetchOnScreen(at('character'))]
      })
    ).toEqual(['busy', 'character', 'list1', 'list2'])
  })

  it('a picture already waiting comes forward when it is asked again, and is downloaded once', async () => {
    expect(
      await order(async () => {
        const list = [
          fetchBuffer(at('advance')),
          fetchOnScreen(at('list1')),
          fetchOnScreen(at('list2'))
        ]
        await later()
        hurry(at('list2'))
        hurry(at('unknown'))
        return list
      })
    ).toEqual(['busy', 'list2', 'list1', 'advance'])
  })

  it('a long scroll is many views: what is on screen now goes before what has been passed', async () => {
    const pause = (): Promise<void> => new Promise((r) => setTimeout(r, 60))
    const names = ['s1', 's2', 's3', 's4', 's5', 's6']
    const asked = await order(async () => {
      const list: Promise<unknown>[] = []
      for (const name of names) {
        list.push(fetchOnScreen(at(name)))
        await pause()
      }
      return list
    })
    expect(asked.indexOf('s6')).toBeLessThan(asked.indexOf('s1'))
    expect(asked.indexOf('s5')).toBeLessThan(asked.indexOf('s2'))
  })

  it('pages and data of the sources go before every picture', async () => {
    expect(
      await order(() => [
        fetchOnScreen(at('picture')),
        fetchText(at('page')),
        fetchBuffer(at('table'), { source: true })
      ])
    ).toEqual(['busy', 'page', 'table', 'picture'])
  })
})

describe('waiting before a retry', () => {
  const run = async (first: Response): Promise<{ at: number[]; result: unknown }> => {
    vi.useFakeTimers()
    const t0 = Date.now()
    const at: number[] = []
    const fetchMock = vi.fn(async () => {
      at.push(Date.now() - t0)
      return at.length === 1 ? first : new Response('', { status: 503 })
    })
    vi.stubGlobal('fetch', fetchMock)
    const result = fetchText('https://a.test/x').catch((e) => e.status)
    await vi.runAllTimersAsync()
    return { at, result: await result }
  }
  const answer = (status: number, retryAfter?: string): Response =>
    new Response('', { status, headers: retryAfter ? { 'Retry-After': retryAfter } : {} })

  it('grows', async () =>
    expect(await run(answer(503))).toEqual({ at: [0, 500, 1500], result: 503 }))
  it('follows Retry-After in seconds', async () =>
    expect((await run(answer(503, '4'))).at).toEqual([0, 4000, 5000]))
  it('follows Retry-After as a date', async () => {
    vi.useFakeTimers({ now: Date.parse('2026-12-22T10:00:00Z') })
    expect((await run(answer(503, 'Tue, 22 Dec 2026 10:00:03 GMT'))).at[1]).toBe(3000)
  })
  it('gives up when the server asks for a long wait', async () =>
    expect(await run(answer(503, '3600'))).toEqual({ at: [0], result: 503 }))
  it('"too many requests" is retried only with Retry-After', async () => {
    expect((await run(answer(429))).at).toEqual([0])
    expect((await run(answer(429, '2'))).at.slice(0, 2)).toEqual([0, 2000])
  })
})

describe('redirects', () => {
  const redirect = (to: string): Response =>
    new Response('moved', { status: 302, headers: { Location: to } })

  it('follows them, also relative ones, and drops the body it does not read', async () => {
    const first = redirect('/y')
    const fetchMock = vi.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(ok('there'))
    vi.stubGlobal('fetch', fetchMock)
    expect(await fetchText('https://a.test/x')).toBe('there')
    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual(['https://a.test/x', 'https://a.test/y'])
    expect(first.bodyUsed).toBe(true)
  })

  it('refuses https to http without asking the http address', async () => {
    const fetchMock = vi.fn(async () => redirect('http://a.test/x'))
    vi.stubGlobal('fetch', fetchMock)
    await expect(fetchText('https://a.test/x')).rejects.toThrow('insecure')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('stops in a loop', async () => {
    const fetchMock = vi.fn(async () => redirect('https://a.test/x'))
    vi.stubGlobal('fetch', fetchMock)
    await expect(fetchText('https://a.test/x')).rejects.toThrow('too many redirects')
    expect(fetchMock).toHaveBeenCalledTimes(6)
  })

  it('real server: the redirect status and address are readable', async () => {
    const server = createServer((req, res) => {
      if (req.url === '/x') res.writeHead(301, { Location: '/y' }).end('moved')
      else res.end('there')
    })
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
    const { port } = server.address() as AddressInfo
    expect(await fetchText(`http://127.0.0.1:${port}/x`)).toBe('there')
    await new Promise((r) => server.close(r))
  })
})

describe('size limit', () => {
  const MB = 1024 * 1024
  /** Sends one MB at a time and counts them. */
  const endless = (
    sent: { mb: number; cancelled: boolean },
    headers: Record<string, string> = {}
  ): Response =>
    new Response(
      new ReadableStream({
        pull(c) {
          sent.mb++
          c.enqueue(new Uint8Array(MB).fill(97))
        },
        cancel() {
          sent.cancelled = true
        }
      }),
      { headers }
    )
  it('stops a text that never ends, without trying again', async () => {
    const sent = { mb: 0, cancelled: false }
    const fetchMock = vi.fn(async () => endless(sent))
    vi.stubGlobal('fetch', fetchMock)
    await expect(fetchText('https://size.test/a')).rejects.toThrow('more than 8 MB')
    expect(sent.mb).toBeLessThan(13)
    expect(sent.cancelled).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
  it('does not even start one that says it is too large', async () => {
    const sent = { mb: 0, cancelled: false }
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => endless(sent, { 'content-length': String(9 * MB) }))
    )
    await expect(fetchJson('https://size.test/b')).rejects.toThrow('more than 8 MB')
    expect(sent.mb).toBeLessThan(3)
  })
  it('lets the largest file of the sources through, 21 MB for Arknights', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(Buffer.alloc(30 * MB)))
    )
    expect((await fetchBuffer('https://size.test/c')).length).toBe(30 * MB)
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => endless({ mb: 0, cancelled: false }))
    )
    await expect(fetchBuffer('https://size.test/d')).rejects.toThrow('more than 64 MB')
  })
  it('reads text as before: characters across two pieces, and no byte order mark', async () => {
    const bytes = Buffer.from('\ufeffé€😀')
    const pieces = new ReadableStream({
      start(c) {
        for (const b of bytes) c.enqueue(Uint8Array.of(b))
        c.close()
      }
    })
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(pieces))
    )
    expect(await fetchText('https://size.test/e')).toBe('é€😀')
  })
})
