import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { HttpError } from '../../src/main/http'
import { createVideoChecker } from '../../src/main/videos'

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'gh-videos-'))
})
afterEach(async () => {
  vi.useRealTimers()
  await rm(dir, { recursive: true, force: true })
})

const SHORT = 'GxT66LIBcE8'
const VIDEO = 'xSXDPwGMGu0'
// what YouTube's oEmbed answered on 2026-12-22 for the address youtube.com/shorts/<id>
const answer = (portrait: boolean): object => ({
  title: '[Chaos Zero Nightmare] Re:Destiny (KARUT Remix)',
  author_name: 'Chaos Zero Nightmare',
  author_url: 'https://www.youtube.com/@ChaosZeroNightmare_EN',
  type: 'video',
  height: portrait ? 200 : 113,
  width: portrait ? 113 : 200
})
const facts = (short: boolean): object => ({
  author: 'Chaos Zero Nightmare',
  authorUrl: 'https://www.youtube.com/@ChaosZeroNightmare_EN',
  short
})
type GetJson = (url: string) => Promise<unknown>

it('tells a Short from a video by the shape YouTube gives for its /shorts/ address', async () => {
  const get = vi.fn<GetJson>(async (url) => answer(url.includes(SHORT)))
  const c = createVideoChecker(dir, get)
  expect(await c.check(SHORT)).toEqual(facts(true))
  expect(await c.check(VIDEO)).toEqual(facts(false))
  expect(get.mock.calls[0][0]).toBe(
    `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/shorts/${SHORT}`)}`
  )
})

it('asks once per video, also after a restart and when asked twice at once', async () => {
  const get = vi.fn<GetJson>(async () => answer(false))
  const c = createVideoChecker(dir, get)
  await Promise.all([c.check(VIDEO), c.check(VIDEO)])
  await c.check(VIDEO)
  await c.check(SHORT)
  const again = createVideoChecker(dir, get)
  expect(await again.check(VIDEO)).toEqual(facts(false))
  expect(await again.check(SHORT)).toEqual(facts(false))
  expect(get).toHaveBeenCalledTimes(2)
})

it('forgets what it knows when the cache is cleared', async () => {
  const get = vi.fn<GetJson>(async () => answer(false))
  const c = createVideoChecker(dir, get)
  await c.check(VIDEO)
  await rm(dir, { recursive: true, force: true })
  c.forget()
  await c.check(VIDEO)
  expect(get).toHaveBeenCalledTimes(2)
})

it.each([
  ['not an object', 'nope'],
  ['no size', { author_name: 'a', author_url: 'https://www.youtube.com/@a' }],
  ['a size that is no number', { ...answer(false), width: '200' }]
])('no clear answer (%s): unknown, not saved', async (_n, body) => {
  const c = createVideoChecker(dir, async () => body)
  expect(await c.check(VIDEO)).toBeNull()
  expect(await createVideoChecker(dir, async () => answer(true)).check(VIDEO)).toEqual(facts(true))
})

it('a private or deleted video is unknown and not asked for again', async () => {
  const get = vi.fn<GetJson>(async (url) => {
    throw new HttpError('HTTP 403', url, 403)
  })
  const c = createVideoChecker(dir, get)
  expect(await c.check(VIDEO)).toBeNull()
  expect(await c.check(VIDEO)).toBeNull()
  expect(await c.check(SHORT)).toBeNull()
  expect(get).toHaveBeenCalledTimes(2)
})

it.each([
  ['no connection', undefined],
  ['too many requests', 429],
  ['server error', 503]
])('%s: stops asking for a while', async (_n, status) => {
  vi.useFakeTimers({ toFake: ['Date'] })
  const get = vi.fn<GetJson>(async (url) => {
    throw new HttpError('x', url, status)
  })
  const c = createVideoChecker(dir, get)
  expect(await c.check(VIDEO)).toBeNull()
  expect(await c.check(SHORT)).toBeNull()
  expect(get).toHaveBeenCalledTimes(1)
  vi.setSystemTime(Date.now() + 11 * 60_000)
  await c.check(SHORT)
  expect(get).toHaveBeenCalledTimes(2)
})

it.each(['', 'short', '../../etc/pas', 'GxT66LIBcE8x', 'GxT66LIB/E8', null, 5])(
  'refuses the id %s',
  async (id) => {
    const get = vi.fn<GetJson>(async () => answer(false))
    expect(await createVideoChecker(dir, get).check(id as string)).toBeNull()
    expect(get).not.toHaveBeenCalled()
  }
)
