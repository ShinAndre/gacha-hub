import { afterEach, describe, expect, it, vi } from 'vitest'
import { makeHub } from '../../src/phone/hub'
import { connectNative, native } from '../../src/phone/native'
import { throughNative } from '../../src/phone/net'
import { PhoneBuffer } from '../../src/phone/node/buffer'
import { readFile, writeFile } from '../../src/phone/node/fs-promises'
import { makeWorker } from '../../src/phone/node/make-worker'
import { basename, dirname, isAbsolute, join } from '../../src/phone/node/path'
import { listLocalTracks } from '../../src/phone/main/music'

afterEach(() => vi.unstubAllGlobals())

/** The Android side: answers what it is told to, and notes what it was asked. */
function androidSide(answers: Record<string, unknown>): { name: string; args: unknown[] }[] {
  const asked: { name: string; args: unknown[] }[] = []
  const port = {
    onmessage: null as ((e: { data: string }) => void) | null,
    postMessage: (text: string) => {
      const { id, name, args } = JSON.parse(text)
      asked.push({ name, args })
      queueMicrotask(() =>
        port.onmessage?.({ data: JSON.stringify({ id, ...(answers[name] as object) }) })
      )
    }
  }
  connectNative(port as unknown as MessagePort)
  return asked
}

describe('the hub of the pages', () => {
  const setup = (): {
    hub: ReturnType<typeof makeHub>
    asked: { id: number; name: string; args: unknown[] }[]
    say: (data: unknown) => void
  } => {
    const asked: { id: number; name: string; args: unknown[] }[] = []
    let hear: (e: unknown) => void = () => {}
    const hub = makeHub({
      postMessage: (m: unknown) => void asked.push(m as (typeof asked)[number]),
      addEventListener: (_: string, l: unknown) => void (hear = l as typeof hear)
    } as never)
    return { hub, asked, say: (data) => hear({ data }) }
  }
  it('gives each answer to the one who asked, in any order', async () => {
    const { hub, asked, say } = setup()
    const [a, b] = [hub.getSettings(), hub.setOwned('hsr', '1', true)]
    expect(asked.map(({ name, args }) => [name, args])).toEqual([
      ['getSettings', []],
      ['setOwned', ['hsr', '1', true]]
    ])
    say({ id: asked[1].id, error: 'no room' })
    say({ id: asked[0].id, value: 'settings' })
    await expect(b).rejects.toThrow('no room')
    expect(await a).toBe('settings')
  })
  it('tells what happens to those who listen, until they stop', () => {
    const { hub, say } = setup()
    const cb = vi.fn()
    const stop = hub.onRefreshing(cb)
    say({ channel: 'hub:refreshing', values: [true] })
    say({ channel: 'hub:cleared', values: [] })
    stop()
    say({ channel: 'hub:refreshing', values: [false] })
    expect(cb.mock.calls).toEqual([[true]])
  })
})

describe('the sources, asked through Android', () => {
  // the mock itself, with what it was called with
  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  const answer = (headers: Record<string, string>, body: string | null = 'x') =>
    vi.fn(async (...asked: Parameters<typeof fetch>) => {
      void asked
      return new Response(body, { headers })
    })
  it('sends the headers of the request and gives back status, headers and body', async () => {
    const ask = answer({ 'X-Status': '404', 'X-H-retry-after': '7' }, 'gone')
    const res = await throughNative(ask)('https://a.test/b?c=1&d', {
      headers: { 'User-Agent': 'GachaHub' }
    })
    expect([res.status, res.headers.get('retry-after'), await res.text()]).toEqual([
      404,
      '7',
      'gone'
    ])
    const [url, init] = ask.mock.calls[0]
    expect(url).toBe('/_net?url=https%3A%2F%2Fa.test%2Fb%3Fc%3D1%26d')
    const sent = init?.headers as Headers
    expect([sent.get('X-Hub'), sent.get('X-H-user-agent')]).toEqual(['1', 'GachaHub'])
  })
  it('gives a redirect as it is, so that http.ts can look at where it goes', async () => {
    const ask = answer({ 'X-Status': '302', 'X-H-location': 'https://b.test/' })
    const res = await throughNative(ask)('https://a.test/')
    expect([res.status, res.headers.get('location')]).toEqual([302, 'https://b.test/'])
  })
  it('has no body when there is none to have', async () => {
    const res = await throughNative(answer({ 'X-Status': '304' }))('https://a.test/')
    expect([res.status, res.body]).toEqual([304, null])
  })
  it('fails as fetch does when the site does not answer', async () => {
    const ask = answer({ 'X-Error': 'no route to host' })
    await expect(throughNative(ask)('https://a.test/')).rejects.toThrow(
      new TypeError('no route to host')
    )
  })
  it('asks the app itself for its own files', async () => {
    const ask = answer({})
    await throughNative(ask)('/assets/a.json')
    expect(ask).toHaveBeenCalledWith('/assets/a.json', undefined)
  })
})

describe('the files', () => {
  it('a missing one has the code the settings and the cache look for', async () => {
    const answers = [new Response('', { status: 404 }), new Response('', { status: 500 })]
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => answers.shift())
    )
    await expect(readFile('/hub/a.json')).rejects.toMatchObject({ code: 'ENOENT' })
    await expect(readFile('/hub/a.json')).rejects.toMatchObject({ code: 'EIO' })
  })
  it('reads bytes or text', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{"a":"é"}'))
    )
    expect(await readFile('/hub/a.json', 'utf8')).toBe('{"a":"é"}')
    expect((await readFile('/hub/a.json')).toString()).toBe('{"a":"é"}')
  })
  it('writes through Android, and an error keeps its code', async () => {
    const asked = androidSide({ write: { error: 'no space', code: 'ENOSPC' }, list: { value: [] } })
    await expect(writeFile('/hub/a.json', '{}')).rejects.toMatchObject({
      message: 'no space',
      code: 'ENOSPC'
    })
    expect(await native('list', '/hub')).toEqual([])
    expect(asked[0]).toEqual({ name: 'write', args: ['/hub/a.json', '{}'] })
  })
})

describe('the parts of Node', () => {
  it('path', () => {
    expect(join('/hub', 'data', '../settings.json')).toBe('/hub/settings.json')
    expect(join('/hub', '..', '..', 'x')).toBe('/x')
    expect([basename('/a/b.json'), dirname('/a/b.json'), dirname('/a')]).toEqual([
      'b.json',
      '/a',
      '/'
    ])
    expect([isAbsolute('/a'), isAbsolute('a')]).toEqual([true, false])
  })
  it('Buffer', () => {
    const a = new PhoneBuffer(new TextEncoder().encode('é'))
    expect([a.toString(), a.equals(PhoneBuffer.alloc(2)), PhoneBuffer.isBuffer(a)]).toEqual([
      'é',
      false,
      true
    ])
  })
  it('a worker gives its data first, then its answer or its error', () => {
    const inside = Object.assign(new EventTarget(), { postMessage: vi.fn(), terminate: vi.fn() })
    const worker = makeWorker(() => inside as unknown as Worker)({ workerData: { a: 1 } })
    const [said, failed] = [vi.fn(), vi.fn()]
    worker.once('message', said)
    worker.once('error', failed)
    inside.dispatchEvent(new MessageEvent('message', { data: 5 }))
    inside.dispatchEvent(new Event('error'))
    expect(inside.postMessage).toHaveBeenCalledWith({ a: 1 }, [])
    expect(said).toHaveBeenCalledWith(5)
    expect(failed.mock.calls[0][0]).toEqual(new Error('the worker stopped'))
  })
})

describe('the music of the phone', () => {
  it('is in the order a person expects, with a safe address', async () => {
    androidSide({ tracks: { value: ['Song 10.mp3', 'Song 2.mp3', 'a & b.ogg'] } })
    expect(await listLocalTracks('', 'hsr', true)).toEqual([
      { title: 'a & b', url: '/_music?path=hsr%2Fa%20%26%20b.ogg' },
      { title: 'Song 2', url: '/_music?path=hsr%2FSong%202.mp3' },
      { title: 'Song 10', url: '/_music?path=hsr%2FSong%2010.mp3' }
    ])
  })
  it('is none before a folder is picked, and an error when it is gone', async () => {
    const asked = androidSide({ tracks: { value: null } })
    expect(await listLocalTracks('', 'hsr')).toEqual([])
    expect(asked).toEqual([])
    await expect(listLocalTracks('', 'hsr', true)).rejects.toThrow('cannot be read')
  })
})
