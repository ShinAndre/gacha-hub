export const USER_AGENT = 'GachaHub/0.1 (uso personale)'

export interface FetchOpts {
  timeoutMs?: number
  retries?: number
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

// One tail promise per host: requests to the same host run one at a time.
const hostQueues = new Map<string, Promise<unknown>>()

function runSerialized<T>(url: string, task: () => Promise<T>): Promise<T> {
  let host: string
  try {
    host = new URL(url).host
  } catch {
    host = url
  }
  const prev = hostQueues.get(host) ?? Promise.resolve()
  const run = prev.then(task, task)
  const tail = run.catch(() => undefined)
  hostQueues.set(host, tail)
  void tail.then(() => {
    if (hostQueues.get(host) === tail) hostQueues.delete(host)
  })
  return run
}

type Body = 'text' | 'buffer'

async function attempt<T extends string | Buffer>(
  url: string,
  timeoutMs: number,
  kind: Body
): Promise<{ value?: T; err?: HttpError; retry: boolean }> {
  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT },
      signal: controller.signal
    })
    if (res.ok) {
      const value = kind === 'text' ? await res.text() : Buffer.from(await res.arrayBuffer())
      return { value: value as T, retry: false }
    }
    await res.body?.cancel().catch(() => undefined)
    return { err: new HttpError(`HTTP ${res.status} per ${url}`, url, res.status), retry: res.status >= 500 }
  } catch (e) {
    const msg = timedOut ? `timeout dopo ${timeoutMs} ms per ${url}` : `errore di rete per ${url}: ${(e as Error).message}`
    return { err: new HttpError(msg, url), retry: true }
  } finally {
    clearTimeout(timer)
  }
}

function fetchBody<T extends string | Buffer>(url: string, opts: FetchOpts, kind: Body): Promise<T> {
  const timeoutMs = opts.timeoutMs ?? 15_000
  const retries = opts.retries ?? 2
  return runSerialized(url, async () => {
    let last: HttpError | undefined
    for (let i = 0; i <= retries; i++) {
      const r = await attempt<T>(url, timeoutMs, kind)
      if (r.value !== undefined) return r.value
      last = r.err
      if (!r.retry) break
    }
    throw last as HttpError
  })
}

export function fetchText(url: string, opts: FetchOpts = {}): Promise<string> {
  return fetchBody<string>(url, opts, 'text')
}

export function fetchBuffer(url: string, opts: FetchOpts = {}): Promise<Buffer> {
  return fetchBody<Buffer>(url, opts, 'buffer')
}

export async function fetchJson<T>(url: string, opts?: FetchOpts): Promise<T> {
  const text = await fetchText(url, opts)
  try {
    return JSON.parse(text) as T
  } catch {
    throw new HttpError(`JSON non valido da ${url}`, url)
  }
}
