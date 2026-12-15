import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchText, HttpError } from '../../src/main/http'

const ok = (body: string): Response => new Response(body, { status: 200 })

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('http', () => {
  it('sends user agent', async () => {
    const fetchMock = vi.fn().mockResolvedValue(ok('hi'))
    vi.stubGlobal('fetch', fetchMock)
    expect(await fetchText('https://a.test/x')).toBe('hi')
    const init = fetchMock.mock.calls[0][1] as RequestInit
    expect(new Headers(init.headers).get('User-Agent')).toBe('GachaHub/0.1 (uso personale)')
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
          init.signal?.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError')))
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
          init.signal?.addEventListener('abort', () => controller.error(new DOMException('aborted', 'AbortError')))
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
})
