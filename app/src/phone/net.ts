import { OURS } from './native'

const NO_BODY = [101, 204, 205, 304]

/**
 * `fetch` for the sources. A page may not read other sites, nor say who it is: the Android side asks for it (Net.java)
 * and gives status and headers beside the body, because a WebView refuses redirects as answers.
 */
export function throughNative(ask: typeof fetch): typeof fetch {
  return async (input, init) => {
    const url = String(input)
    if (!url.startsWith('https:')) return ask(input, init)
    const headers = new Headers(OURS)
    new Headers(init?.headers).forEach((value, name) => headers.set(`X-H-${name}`, value))
    const res = await ask(`/_net?url=${encodeURIComponent(url)}`, {
      headers,
      signal: init?.signal ?? null
    })
    const answered = res.headers.get('X-Status')
    if (!answered) {
      await res.body?.cancel().catch(() => undefined)
      throw new TypeError(res.headers.get('X-Error') ?? 'no answer')
    }
    const status = Number(answered)
    const given = new Headers()
    for (const name of ['location', 'retry-after', 'content-length', 'content-type']) {
      const value = res.headers.get(`X-H-${name}`)
      if (value !== null) given.set(name, value)
    }
    return new Response(NO_BODY.includes(status) ? null : res.body, { status, headers: given })
  }
}
