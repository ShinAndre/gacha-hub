import type { SourceErrorCode } from '../shared/types'

export const USER_AGENT = 'GachaHub/0.1 (personal use)'

export interface FetchOpts {
  timeoutMs?: number
  retries?: number
  /** Data of a source, not a picture: goes before every picture. Text always does. */
  source?: boolean
  headers?: Record<string, string>
}

export class HttpError extends Error {
  status?: number
  url: string
  constructor(message: string, url: string, status?: number) {
    super(message)
    this.name = 'HttpError'
    this.url = url
    this.status = status
  }
}

/** No answer from the server: offline, unknown host, timeout. */
export const isNetworkError = (e: unknown): boolean =>
  e instanceof HttpError && e.status === undefined

/** What went wrong with a source. Whatever is not a request error comes from reading the page. */
export function sourceErrorCode(e: unknown): SourceErrorCode {
  if (!(e instanceof HttpError)) return 'layout'
  if (e.status === 403) return 'refused'
  return e.status === 404 || e.status === 410 ? 'not-found' : 'unreachable'
}

interface Waiting {
  url: string
  /** The highest goes first; among equals, the one that came first. */
  rank: number
  start: () => void
}

/** In advance: pictures nobody is looking at yet. On-screen ranks grow from here, pages and data go before them all. */
const IN_ADVANCE = 0
const SOURCE = Infinity
/**
 * Pictures asked for within this time from the first belong to the same view and keep its order, top to bottom. Counted
 * from the first and not from the latest, or a long scroll would be one view with what is on screen now at its end.
 */
const VIEW_MS = 100

let view = { rank: IN_ADVANCE, start: -Infinity }

/** The view opened last goes before the one the person has left. */
function onScreenRank(): number {
  const now = performance.now()
  if (now - view.start > VIEW_MS) view = { rank: view.rank + 1, start: now }
  return view.rank
}

/**
 * Requests to the same host run one at a time. The pictures of Atlas Academy arrive slowly, whatever the line: a few
 * together, as a browser asks for them.
 */
const SLOW: Record<string, { together: number; timeoutMs: number }> = {
  'static.atlasacademy.io': { together: 4, timeoutMs: 60_000 }
}
/** A host is in the map while something of it runs, with the requests that wait. */
const hostQueues = new Map<string, { running: number; waiting: Waiting[] }>()

function hostOf(url: string): string {
  try {
    return new URL(url).host
  } catch {
    return url
  }
}

async function runSerialized<T>(url: string, rank: number, task: () => Promise<T>): Promise<T> {
  const host = hostOf(url)
  const queue = hostQueues.get(host) ?? { running: 0, waiting: [] }
  hostQueues.set(host, queue)
  // one that ends gives its place to the next, which is already counted
  if (queue.running < (SLOW[host]?.together ?? 1)) queue.running++
  else await new Promise<void>((start) => queue.waiting.push({ url, rank, start }))
  try {
    return await task()
  } finally {
    const { waiting } = queue
    const next = waiting.reduce<Waiting | undefined>(
      (best, w) => (!best || w.rank > best.rank ? w : best),
      undefined
    )
    if (next) {
      waiting.splice(waiting.indexOf(next), 1)
      next.start()
    } else if (--queue.running === 0) hostQueues.delete(host)
  }
}

/** Brings forward a picture that is already waiting, because it is on screen now. */
export function hurry(url: string): void {
  const found = hostQueues.get(hostOf(url))?.waiting.find((w) => w.url === url)
  if (found) found.rank = Math.max(found.rank, onScreenRank())
}

type Body = 'text' | 'buffer'

const MAX_REDIRECTS = 5
const RETRY_DELAY = 500
/** Longest wait a server may ask for: the other requests to that host are waiting too. */
const MAX_RETRY_AFTER = 10_000

const MB = 1024 * 1024
/**
 * Largest answers, once decompressed. In December 2026 the largest page or JSON read as text has 0.6 MB for the games of
 * the app and 3 to 4 MB for a tier list of gacha.gg with hundreds of characters (AFK Arena), and the largest file, the Arknights table, 21 MB. The time to read a hostile page grows with its size.
 */
const MAX_SIZE: Record<Body, number> = { text: 8 * MB, buffer: 64 * MB }

const cancelBody = async (res: Response): Promise<void> => {
  await res.body?.cancel().catch(() => undefined)
}

/** Follows redirects itself, so that an https address never ends up on plain http. */
async function follow(
  url: string,
  signal: AbortSignal,
  headers: Record<string, string> = {}
): Promise<Response> {
  let at = url
  for (let hops = 0; ; hops++) {
    const res = await fetch(at, {
      headers: { ...headers, 'User-Agent': USER_AGENT },
      signal,
      redirect: 'manual'
    })
    const location = [301, 302, 303, 307, 308].includes(res.status) && res.headers.get('location')
    if (!location) return res
    await cancelBody(res)
    const next = new URL(location, at).toString()
    if (at.startsWith('https:') && !next.startsWith('https:'))
      throw new HttpError(`redirect to an insecure address refused for ${url}`, url, res.status)
    if (hops === MAX_REDIRECTS)
      throw new HttpError(`too many redirects for ${url}`, url, res.status)
    at = next
  }
}

/** The whole body; stops receiving as soon as it is too large. */
async function readBody(res: Response, url: string, max: number): Promise<Buffer> {
  const tooLarge = (): HttpError =>
    new HttpError(`more than ${max / MB} MB from ${url}`, url, res.status)
  if (Number(res.headers.get('content-length')) > max) {
    await cancelBody(res)
    throw tooLarge()
  }
  const pieces: Uint8Array[] = []
  let size = 0
  // leaving the loop early cancels the download
  for await (const piece of (res.body ?? []) as unknown as AsyncIterable<Uint8Array>) {
    size += piece.length
    if (size > max) throw tooLarge()
    pieces.push(piece)
  }
  // memory of its own, not of Node's shared pool: the Arknights table is handed over to a worker
  const whole = Buffer.alloc(size)
  let at = 0
  for (const piece of pieces) {
    whole.set(piece, at)
    at += piece.length
  }
  return whole
}

/** Milliseconds asked for by a Retry-After header (seconds or a date), if any. */
function retryAfter(res: Response): number | undefined {
  const raw = res.headers.get('retry-after')?.trim()
  if (!raw) return undefined
  const ms = /^\d+$/.test(raw) ? Number(raw) * 1000 : Date.parse(raw) - Date.now()
  return Number.isNaN(ms) ? undefined : Math.max(0, ms)
}

async function attempt<T extends string | Buffer>(
  url: string,
  timeoutMs: number,
  kind: Body,
  headers?: Record<string, string>
): Promise<{ value?: T; err?: HttpError; retry: boolean; wait?: number }> {
  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)
  try {
    const res = await follow(url, controller.signal, headers)
    if (res.ok) {
      const bytes = await readBody(res, url, MAX_SIZE[kind])
      const value = kind === 'text' ? new TextDecoder().decode(bytes) : bytes
      return { value: value as T, retry: false }
    }
    await cancelBody(res)
    const wait = retryAfter(res)
    // "Too many requests" is only tried again when the server says when.
    const retry = res.status >= 500 || (res.status === 429 && wait !== undefined)
    return {
      err: new HttpError(`HTTP ${res.status} for ${url}`, url, res.status),
      retry: retry && (wait ?? 0) <= MAX_RETRY_AFTER,
      wait
    }
  } catch (e) {
    if (e instanceof HttpError) return { err: e, retry: false }
    const msg = timedOut
      ? `timeout after ${timeoutMs} ms for ${url}`
      : `network error for ${url}: ${(e as Error).message}`
    return { err: new HttpError(msg, url), retry: true }
  } finally {
    clearTimeout(timer)
  }
}

function fetchBody<T extends string | Buffer>(
  url: string,
  opts: FetchOpts,
  kind: Body,
  rank: number
): Promise<T> {
  const timeoutMs = opts.timeoutMs ?? SLOW[hostOf(url)]?.timeoutMs ?? 15_000
  const retries = opts.retries ?? 2
  return runSerialized(url, rank, async () => {
    let last: HttpError | undefined
    for (let i = 0; i <= retries; i++) {
      const r = await attempt<T>(url, timeoutMs, kind, opts.headers)
      if (r.value !== undefined) return r.value
      last = r.err
      if (!r.retry || i === retries) break
      const delay = Math.max(r.wait ?? 0, RETRY_DELAY * 2 ** i)
      await new Promise((done) => setTimeout(done, delay))
    }
    throw last as HttpError
  })
}

export function fetchText(url: string, opts: FetchOpts = {}): Promise<string> {
  return fetchBody<string>(url, opts, 'text', SOURCE)
}

export function fetchBuffer(url: string, opts: FetchOpts = {}): Promise<Buffer> {
  return fetchBody<Buffer>(url, opts, 'buffer', opts.source ? SOURCE : IN_ADVANCE)
}

/** A picture the person is looking at. */
export function fetchOnScreen(url: string): Promise<Buffer> {
  return fetchBody<Buffer>(url, {}, 'buffer', onScreenRank())
}

export async function fetchJson<T>(url: string, opts?: FetchOpts): Promise<T> {
  const text = await fetchText(url, opts)
  try {
    return JSON.parse(text) as T
  } catch {
    throw new HttpError(`invalid JSON from ${url}`, url, 200)
  }
}
