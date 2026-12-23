import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import raw from '../../fixtures/hsr/mihomo-700000000.json'
import { HttpError } from '../../src/main/http'
import { createHandlers, type Handlers, type IpcDeps } from '../../src/main/ipc'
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
  const win = { isDestroyed: () => false, webContents: { send: (channel: string, value: unknown) => sent.push([channel, value]) } }
  return { h: createHandlers({ userData: dir, getWindow: () => win as never, ...over }, async () => {}), sent }
}
const busy = (sent: [string, unknown][]): unknown[] => sent.filter(([c]) => c === 'hub:refreshing').map(([, v]) => v)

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
  expect(await h.getSources()).toMatchObject([{ state: { state: 'saved', fetchedAt: state.fetchedAt, error: 'disk full' }, data: 1 }])
})

describe('refresh by itself', () => {
  const HOUR = 3_600_000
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
    for (const [minutes, calls] of [[1, 1], [28, 1], [2, 2], [1, 2], [30, 3]]) {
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
    expect(await account(h)).toBeUndefined()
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
