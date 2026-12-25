import { EventEmitter } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import raw from '../../fixtures/hsr/mihomo-700000000.json'
import { HttpError } from '../../src/main/http'
import { createHandlers, keepFresh, type Handlers, type IpcDeps } from '../../src/main/ipc'
import type { Provider } from '../../src/main/providers/types'

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'gh-again-'))
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(async () => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  await rm(dir, { recursive: true, force: true, maxRetries: 5 })
})

const source = (id: string, fetch: () => Promise<unknown>): Provider<unknown> => ({
  id,
  game: 'hsr',
  kind: 'codes',
  label: id,
  sourceUrl: 'https://x.test',
  schema: z.any(),
  fetch
})
const setup = (over: Partial<IpcDeps>): { h: Handlers; sent: [string, unknown][] } => {
  const sent: [string, unknown][] = []
  const win = {
    isDestroyed: () => false,
    webContents: { send: (channel: string, value: unknown) => sent.push([channel, value]) }
  }
  return {
    h: createHandlers({ userData: dir, getWindow: () => win as never, ...over }, async () => {}),
    sent
  }
}
const busy = (sent: [string, unknown][]): unknown[] =>
  sent.filter(([c]) => c === 'hub:refreshing').map(([, v]) => v)

describe('a refresh asked for while one runs', () => {
  it('downloads a source switched on meanwhile, in one more run', async () => {
    let go: () => void = () => {}
    const slow = vi.fn(() => new Promise((r) => (go = () => r(1))))
    const added = vi.fn(async () => 1)
    const { h, sent } = setup({ providers: [source('slow', slow), source('added', added)] })
    await h.setSource('added', false)
    const first = h.refreshAll()
    await vi.waitFor(() => expect(slow).toHaveBeenCalledTimes(1))
    await h.setSource('added', true)
    const [second, third] = [h.refreshAll(), h.refreshAll()]
    expect(added).not.toHaveBeenCalled()
    go()
    await first
    await vi.waitFor(() => expect(slow).toHaveBeenCalledTimes(2))
    go()
    await Promise.all([second, third])
    expect(added).toHaveBeenCalledTimes(1)
    expect(slow).toHaveBeenCalledTimes(2)
    // one busy period, both runs included
    expect(busy(sent)).toEqual([true, false])
  })

  it('joins it when nothing has changed', async () => {
    const fetch = vi.fn(async () => 1)
    const { h } = setup({ providers: [source('a', fetch)] })
    await Promise.all([h.refreshAll(), h.refreshAll()])
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(await h.getRefreshing()).toBe(false)
  })
})

it('a source that stops answering keeps what it had shown, with its date', async () => {
  const fetch = vi.fn(async (): Promise<unknown> => 1)
  const failing = async (): Promise<void> => Promise.reject(new Error('disk full'))
  const { h } = setup({ providers: [source('a', fetch)] })
  await h.refreshAll()
  const [{ state }] = await h.getSources()
  // the copy on disk is lost, and the source does not answer
  await rm(join(dir, 'data'), { recursive: true })
  fetch.mockImplementation(failing)
  await h.refreshAll()
  expect(await h.getSources()).toMatchObject([
    { state: { state: 'saved', fetchedAt: state.fetchedAt, error: 'disk full' }, data: 1 }
  ])
})

it('"Clear cache" with a source that does not answer leaves nothing on the page', async () => {
  const fetch = vi.fn(async (): Promise<unknown> => 1)
  const { h, sent } = setup({ providers: [source('a', fetch)] })
  await h.refreshAll()
  fetch.mockImplementation(async () => Promise.reject(new HttpError('offline', 'https://x.test')))
  sent.length = 0
  await h.clearCache()
  await vi.waitFor(async () =>
    expect(await h.getSources()).toMatchObject([{ state: { state: 'error' }, data: null }])
  )
  const channels = sent.map(([c]) => c).filter((c) => /cleared|source$/.test(c))
  expect(channels).toEqual(['hub:cleared', 'hub:source'])
})

describe('what makes the refresh by itself start', () => {
  const MINUTE = 60_000
  const start = (): {
    app: EventEmitter
    power: EventEmitter
    refreshIfOld: ReturnType<typeof vi.fn>
  } => {
    vi.useFakeTimers()
    const [app, power, refreshIfOld] = [
      new EventEmitter(),
      new EventEmitter(),
      vi.fn(async () => {})
    ]
    keepFresh({ refreshIfOld }, app as never, power as never)
    return { app, power, refreshIfOld }
  }
  it('using the window again, and every 10 minutes', () => {
    const { app, refreshIfOld } = start()
    app.emit('browser-window-focus')
    expect(refreshIfOld).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(10 * MINUTE)
    expect(refreshIfOld).toHaveBeenCalledTimes(2)
    vi.advanceTimersByTime(20 * MINUTE)
    expect(refreshIfOld).toHaveBeenCalledTimes(4)
  })
  it('after sleep only once the network has had 30 seconds', () => {
    const { app, power, refreshIfOld } = start()
    power.emit('suspend')
    app.emit('browser-window-focus')
    power.emit('resume')
    app.emit('browser-window-focus')
    vi.advanceTimersByTime(29_000)
    expect(refreshIfOld).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1000)
    expect(refreshIfOld).toHaveBeenCalledTimes(1)
    app.emit('browser-window-focus')
    expect(refreshIfOld).toHaveBeenCalledTimes(2)
  })
})

describe('refresh by itself', () => {
  const HOUR = 3_600_000
  it('after half an hour asks again only the sources that did not answer', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const good = vi.fn(async () => 1)
    const refused = vi.fn(async () =>
      Promise.reject(new HttpError('HTTP 403', 'https://x.test', 403))
    )
    let go: () => void = () => {}
    const down = vi.fn(async (): Promise<unknown> =>
      Promise.reject(new HttpError('offline', 'https://x.test'))
    )
    const { h } = setup({
      providers: [source('good', good), source('refused', refused), source('down', down)]
    })
    const calls = (): number[] => [good, refused, down].map((f) => f.mock.calls.length)
    await h.startupRefresh()
    vi.setSystemTime(Date.now() + 0.4 * HOUR)
    await h.refreshIfOld()
    expect(calls()).toEqual([1, 1, 1])
    vi.setSystemTime(Date.now() + 0.2 * HOUR)
    await h.refreshIfOld()
    expect(calls()).toEqual([1, 1, 2])
    down.mockImplementation(() => new Promise((r) => (go = () => r(1))))
    vi.setSystemTime(Date.now() + 0.6 * HOUR)
    const partial = h.refreshIfOld()
    await vi.waitFor(() => expect(calls()).toEqual([1, 1, 3]))
    // "Update all" meanwhile is about all of them
    const all = h.refreshAll()
    go()
    await partial
    await vi.waitFor(() => expect(calls()).toEqual([2, 2, 4]))
    go()
    await all
    vi.setSystemTime(Date.now() + 5.9 * HOUR)
    await h.refreshIfOld()
    expect(calls()).toEqual([2, 2, 4])
    vi.setSystemTime(Date.now() + 0.2 * HOUR)
    const last = h.refreshIfOld()
    await vi.waitFor(() => expect(calls()).toEqual([3, 3, 5]))
    go()
    await last
  })
  it('when the connection is back, at once and after the one that was running without it', async () => {
    const good = vi.fn(async () => 1)
    let fail: () => void = () => {}
    const down = vi.fn(
      (): Promise<unknown> =>
        new Promise((_, no) => (fail = () => no(new HttpError('offline', 'https://x.test'))))
    )
    const { h } = setup({ providers: [source('good', good), source('down', down)] })
    const first = h.startupRefresh()
    await vi.waitFor(() => expect(down).toHaveBeenCalledTimes(1))
    const again = h.refreshIfOld(true)
    down.mockResolvedValue(1)
    fail()
    await Promise.all([first, again])
    expect([good, down].map((f) => f.mock.calls.length)).toEqual([1, 2])
    // nothing is missing now
    await h.refreshIfOld(true)
    expect([good, down].map((f) => f.mock.calls.length)).toEqual([1, 2])
  })
  it('when the last one is over 6 hours old, never before the first and never two at once', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const fetch = vi.fn(async () => 1)
    const { h } = setup({ providers: [source('a', fetch)] })
    await h.refreshIfOld()
    expect(fetch).not.toHaveBeenCalled()
    await h.startupRefresh()
    vi.setSystemTime(Date.now() + 5.9 * HOUR)
    await h.refreshIfOld()
    expect(fetch).toHaveBeenCalledTimes(1)
    vi.setSystemTime(Date.now() + 0.2 * HOUR)
    await Promise.all([h.refreshIfOld(), h.refreshIfOld()])
    expect(fetch).toHaveBeenCalledTimes(2)
    await h.refreshIfOld()
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('tries again after half an hour when no source has answered', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const fetch = vi.fn(async () => Promise.reject(new HttpError('offline', 'https://x.test')))
    const { h } = setup({ providers: [source('a', fetch)] })
    await h.startupRefresh()
    for (const [minutes, calls] of [
      [1, 1],
      [28, 1],
      [2, 2],
      [1, 2],
      [30, 3]
    ]) {
      vi.setSystemTime(Date.now() + minutes * 60_000)
      await h.refreshIfOld()
      expect(fetch).toHaveBeenCalledTimes(calls)
    }
  })
})

describe('the linked account', () => {
  const UID = '700000000'
  const account = async (h: Handlers): Promise<unknown> =>
    (await h.getSources()).find((s) => s.state.providerId === 'hsr.account')?.state.state

  const shownUid = async (h: Handlers): Promise<unknown> =>
    (
      (await h.getSources()).find((s) => s.state.providerId === 'hsr.account')?.data as {
        uid?: string
      } | null
    )?.uid
  /** Answers with the UID asked for, when `gates` lets it. */
  const byUid = (gates: Record<string, Promise<unknown>>): ReturnType<typeof vi.fn> =>
    vi.fn(async (url: string) => {
      const uid = /(\d+)\?/.exec(url)![1]
      await gates[uid]
      return { ...raw, player: { ...raw.player, uid } }
    })
  const gate = (): { wait: Promise<void>; open: () => void } => {
    let open: () => void = () => {}
    return { wait: new Promise<void>((r) => (open = r)), open: () => open() }
  }

  it('a refresh that starts while another UID is being linked does not put the old one back', async () => {
    const gates: Record<string, Promise<unknown>> = {}
    const { h } = setup({ providers: [], fetchJson: byUid(gates) as never })
    await h.linkAccount('hsr', UID)
    const [old, other] = [gate(), gate()]
    Object.assign(gates, { [UID]: old.wait, 123456789: other.wait })
    const link = h.linkAccount('hsr', '123456789')
    const refresh = h.refreshAll()
    await new Promise((r) => setTimeout(r, 50))
    other.open()
    await link
    old.open()
    await refresh
    expect((await h.getSettings()).uid.hsr).toBe('123456789')
    expect(await shownUid(h)).toBe('123456789')
  })

  it('a UID saved in any other way while the showcase arrives is kept too', async () => {
    const gates: Record<string, Promise<unknown>> = {}
    const fetchJson = byUid(gates)
    const { h } = setup({ providers: [], fetchJson: fetchJson as never })
    await h.linkAccount('hsr', UID)
    const old = gate()
    gates[UID] = old.wait
    const refresh = h.refreshAll()
    await vi.waitFor(() => expect(fetchJson).toHaveBeenCalledTimes(2))
    await h.setSettings({ uid: { hsr: '123456789' } })
    old.open()
    await refresh
    expect((await h.getSettings()).uid.hsr).toBe('123456789')
  })

  it('a mistyped UID does not cancel the download after "Clear cache"', async () => {
    const bad = gate()
    const fetchJson = vi.fn(async (url: string) => {
      if (url.includes(UID)) return raw
      await bad.wait
      throw new HttpError('HTTP 404', 'https://x.test', 404)
    })
    const { h } = setup({ providers: [], fetchJson: fetchJson as never })
    await h.linkAccount('hsr', UID)
    const wrong = h.linkAccount('hsr', '123456789')
    await h.clearCache()
    bad.open()
    expect((await wrong).state.errorCode).toBe('not-found')
    // on a busy disk the deletion takes a while
    await vi.waitFor(async () => expect(await account(h)).toBe('fresh'), 4000)
    expect(await shownUid(h)).toBe(UID)
  })

  it('that cannot be downloaded after "Clear cache" says so, without what was cleared', async () => {
    const fetchJson = vi.fn(async (): Promise<unknown> => raw)
    const { h } = setup({ providers: [], fetchJson: fetchJson as never })
    await h.linkAccount('hsr', UID)
    await h.refreshAll()
    fetchJson.mockRejectedValue(new HttpError('offline', 'https://x.test'))
    await h.clearCache()
    await vi.waitFor(async () => expect(await account(h)).toBe('error'))
    expect((await h.getSources())[0]).toMatchObject({
      state: { errorCode: 'unreachable' },
      data: null
    })
  })

  it('that the page could not link at an offline start is asked for again after 30 minutes', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const later = (minutes: number): void => void vi.setSystemTime(Date.now() + minutes * 60_000)
    const offline = new HttpError('offline', 'https://x.test')
    const fetchJson = vi.fn(async (): Promise<unknown> => Promise.reject(offline))
    const other = vi.fn(async () => 1)
    const { h } = setup({ providers: [source('a', other)], fetchJson: fetchJson as never })
    await h.setSettings({ uid: { hsr: UID } })
    // the page links by itself, before or after the end of the refresh
    await Promise.all([h.startupRefresh(), h.linkAccount('hsr', UID)])
    expect(fetchJson).toHaveBeenCalledTimes(1)
    later(31)
    await h.refreshIfOld()
    expect(fetchJson).toHaveBeenCalledTimes(2)
    // still offline: the mark stays, and the source that had answered is left alone
    fetchJson.mockResolvedValue(raw)
    later(31)
    await h.refreshIfOld()
    expect(fetchJson).toHaveBeenCalledTimes(3)
    expect(await account(h)).toBe('fresh')
    later(31)
    await h.refreshIfOld()
    expect(fetchJson).toHaveBeenCalledTimes(3)
    expect(other).toHaveBeenCalledTimes(1)
  })

  it('a UID that is not the linked one, or one linked by hand since, asks for nothing later', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const later = (): void => void vi.setSystemTime(Date.now() + 31 * 60_000)
    const fetchJson = vi.fn(async (): Promise<unknown> => raw)
    const { h } = setup({ providers: [], fetchJson: fetchJson as never })
    await h.startupRefresh()
    await h.linkAccount('hsr', UID)
    fetchJson.mockRejectedValue(new HttpError('offline', 'https://x.test'))
    await h.linkAccount('hsr', '123456789')
    later()
    await h.refreshIfOld()
    expect(fetchJson).toHaveBeenCalledTimes(2)
    await h.linkAccount('hsr', UID)
    fetchJson.mockResolvedValue(raw)
    await h.linkAccount('hsr', UID)
    later()
    await h.refreshIfOld()
    expect(fetchJson).toHaveBeenCalledTimes(4)
  })

  it('an empty showcase is no trouble with the format', async () => {
    const fetchJson = vi.fn(async (): Promise<unknown> => raw)
    const { h } = setup({ providers: [], fetchJson: fetchJson as never })
    await h.linkAccount('hsr', UID)
    fetchJson.mockResolvedValue({ ...raw, characters: [] })
    const { state } = await h.linkAccount('hsr', UID)
    expect(state).toMatchObject({
      state: 'saved',
      error: expect.stringMatching(/^Empty or private/)
    })
    expect(state.errorCode).toBeUndefined()
  })

  it('is downloaded again after "Clear cache" and with "Update all", not at the start', async () => {
    const fetchJson = vi.fn(async () => raw)
    const { h } = setup({ providers: [], fetchJson: fetchJson as never })
    await h.linkAccount('hsr', UID)
    await h.startupRefresh()
    expect(fetchJson).toHaveBeenCalledTimes(1)
    await h.clearCache()
    await vi.waitFor(async () => expect(await account(h)).toBe('fresh'))
    expect(fetchJson).toHaveBeenCalledTimes(2)
    await h.refreshAll()
    expect(fetchJson).toHaveBeenCalledTimes(3)
    await h.setSource('hsr.account', false)
    await h.refreshAll()
    expect(fetchJson).toHaveBeenCalledTimes(3)
  })

  it('a UID linked meanwhile is not replaced by the old one', async () => {
    const answers: (() => void)[] = []
    const fetchJson = vi.fn((url: string) => {
      const uid = /(\d+)\?/.exec(url)![1]
      return new Promise((r) => answers.push(() => r({ ...raw, player: { ...raw.player, uid } })))
    })
    const { h } = setup({ providers: [], fetchJson: fetchJson as never })
    const first = h.linkAccount('hsr', UID)
    await vi.waitFor(() => expect(answers).toHaveLength(1))
    answers[0]()
    await first
    const refresh = h.refreshAll()
    await vi.waitFor(() => expect(answers).toHaveLength(2))
    const other = h.linkAccount('hsr', '123456789')
    await vi.waitFor(() => expect(answers).toHaveLength(3))
    answers[2]()
    expect((await other).state.state).toBe('fresh')
    answers[1]()
    await refresh
    expect((await h.getSettings()).uid.hsr).toBe('123456789')
    expect(await shownUid(h)).toBe('123456789')
  })
})

it('the cache folder is shown and opened by its fixed path', async () => {
  const openPath = vi.fn(async (): Promise<string> => '')
  const { h } = setup({ providers: [], openPath })
  expect(await h.getCacheDir()).toBe(dir)
  await (h.openCacheDir as (path?: string) => Promise<void>)('C:\\Windows')
  expect(openPath.mock.calls).toEqual([[dir]])
  openPath.mockResolvedValue('no')
  await expect(h.openCacheDir()).rejects.toThrow('no')
})
