import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writeCache } from '../../src/main/cache'
import { HttpError } from '../../src/main/http'
import { createVideoChecker, type VideoChecker } from '../../src/main/videos'
import type { VideoFacts } from '../../src/shared/music'

let dir: string
let now: number
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'gh-videos-'))
  now = Date.parse('2026-12-24T12:00:00Z')
})
afterEach(async () => {
  await rm(dir, { recursive: true, force: true, maxRetries: 5 })
})

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE
const [A, B, C, D] = ['AAAAAAAAAAA', 'BBBBBBBBBBB', 'CCCCCCCCCCC', 'DDDDDDDDDDD']
// what YouTube's oEmbed answered on 2026-12-22 for the address youtube.com/shorts/<id>
const answer = (portrait: boolean): object => ({
  title: '[Chaos Zero Nightmare] Re:Destiny (KARUT Remix)',
  author_name: 'Chaos Zero Nightmare',
  author_url: 'https://www.youtube.com/@ChaosZeroNightmare_EN',
  type: 'video',
  height: portrait ? 200 : 113,
  width: portrait ? 113 : 200
})
const facts = (short: boolean): VideoFacts => ({
  author: 'Chaos Zero Nightmare',
  authorUrl: 'https://www.youtube.com/@ChaosZeroNightmare_EN',
  short
})
type GetJson = (url: string) => Promise<unknown>
let slept: number[]
const create = (getJson: GetJson): VideoChecker => {
  slept = []
  return createVideoChecker(dir, getJson, {
    now: () => now,
    sleep: async (ms) => {
      slept.push(ms)
      now += ms
    }
  })
}
const failing = (status?: number): GetJson =>
  vi.fn<GetJson>(async (url) => {
    throw new HttpError('x', url, status)
  })
const stored = async (): Promise<Record<string, unknown>> =>
  JSON.parse(await readFile(join(dir, 'youtube.videos.json'), 'utf8')).data

it('tells a Short from a video by the shape YouTube gives for its /shorts/ address', async () => {
  const get = vi.fn<GetJson>(async (url) => answer(url.includes(A)))
  const c = create(get)
  expect(await c.check(A)).toEqual({ facts: facts(true) })
  expect(await c.check(B)).toEqual({ facts: facts(false) })
  expect(get.mock.calls[0][0]).toBe(
    `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/shorts/${A}`)}`
  )
})

it('asks once per video, also after a restart and when asked twice at once', async () => {
  const get = vi.fn<GetJson>(async () => answer(false))
  const c = create(get)
  await Promise.all([c.check(A), c.check(A)])
  await c.check(A)
  await c.check(B)
  const again = create(get)
  expect(await again.check(A)).toEqual({ facts: facts(false) })
  expect(await again.check(B)).toEqual({ facts: facts(false) })
  expect(get).toHaveBeenCalledTimes(2)
})

it('spreads the requests after the first few; saved answers do not wait', async () => {
  const get = vi.fn<GetJson>(async () => answer(false))
  const ids = Array.from({ length: 12 }, (_, i) => `video-id-${String(i).padStart(2, '0')}`)
  const c = create(get)
  for (const id of ids.slice(0, 5)) await c.check(id)
  expect(slept).toEqual([])
  for (const id of ids.slice(5)) await c.check(id)
  expect(slept).toHaveLength(7)
  expect(Math.min(...slept)).toBeGreaterThanOrEqual(200)
  const again = create(get)
  for (const id of ids) await again.check(id)
  expect(slept).toEqual([])
})

describe('no answer', () => {
  it.each([
    ['not an object', 'nope'],
    ['no size', { author_name: 'a', author_url: 'https://www.youtube.com/@a' }],
    ['a size that is no number', { ...answer(false), width: '200' }]
  ])('unclear (%s): final for this run, not saved', async (_n, body) => {
    const get = vi.fn<GetJson>(async () => body)
    const c = create(get)
    expect(await c.check(A)).toEqual({ facts: null })
    expect(await c.check(A)).toEqual({ facts: null })
    expect(get).toHaveBeenCalledTimes(1)
    expect(await create(async () => answer(true)).check(A)).toEqual({ facts: facts(true) })
  })

  it.each([
    ['no connection', undefined],
    ['too many requests', 429],
    ['server error', 503]
  ])('%s: says when to try again, asks nothing meanwhile, then asks', async (_n, status) => {
    const get = vi.fn(failing(status))
    const c = create(get)
    expect(await c.check(A)).toEqual({ facts: null, retryIn: 10 * MINUTE })
    now += MINUTE
    expect(await c.check(B)).toEqual({ facts: null, retryIn: 9 * MINUTE })
    expect(get).toHaveBeenCalledTimes(1)
    now += 9 * MINUTE
    get.mockImplementation(async () => answer(true))
    expect(await c.check(A)).toEqual({ facts: facts(true) })
    expect(await c.check(B)).toEqual({ facts: facts(true) })
  })

  it('a deleted video is final', async () => {
    const get = failing(404)
    const c = create(get)
    expect(await c.check(A)).toEqual({ facts: null })
    expect(await c.check(A)).toEqual({ facts: null })
    expect(get).toHaveBeenCalledTimes(1)
  })

  it('one 403 is tried once more later, then final; the others go on', async () => {
    const get = vi.fn<GetJson>(async (url) => {
      if (url.includes(A)) throw new HttpError('x', url, 403)
      return answer(false)
    })
    const c = create(get)
    expect(await c.check(A)).toEqual({ facts: null, retryIn: 10 * MINUTE })
    expect(await c.check(A)).toEqual({ facts: null, retryIn: 10 * MINUTE })
    expect(get).toHaveBeenCalledTimes(1)
    expect(await c.check(B)).toEqual({ facts: facts(false) })
    now += 11 * MINUTE
    expect(await c.check(A)).toEqual({ facts: null })
    expect(await c.check(A)).toEqual({ facts: null })
    expect(get).toHaveBeenCalledTimes(3)
  })

  it('three 403 in a row look like a block: a pause for all', async () => {
    const get = vi.fn(failing(403))
    const c = create(get)
    for (const id of [A, B, C]) await c.check(id)
    expect(await c.check(D)).toEqual({ facts: null, retryIn: 10 * MINUTE })
    expect(get).toHaveBeenCalledTimes(3)
    now += 10 * MINUTE
    get.mockImplementation(async () => answer(true))
    for (const id of [A, B, C, D]) expect(await c.check(id)).toEqual({ facts: facts(true) })
  })
})

describe('known from the start', () => {
  const KNOWN = [
    'GxT66LIBcE8',
    'EFjtExknOME',
    'm_4RupO40C4',
    'kU0vYwnSh_k',
    'sQ_OZnqGSo4',
    '6PzKXR62aZw'
  ]
  it('the excluded videos of the shipped playlists need no request', async () => {
    const get = failing()
    const c = create(get)
    for (const id of KNOWN) expect((await c.check(id)).facts?.short).toBe(true)
    expect((await c.check('ZBM9cvABSMo')).facts).toMatchObject({ author: 'NARUMI', short: false })
    expect(get).not.toHaveBeenCalled()
  })
})

describe('exclusions are checked again after 30 days', () => {
  const save = (checkedAt: string, f: VideoFacts): Promise<void> =>
    writeCache(dir, {
      providerId: 'youtube.videos',
      sourceUrl: 'x',
      fetchedAt: checkedAt,
      data: { [A]: { ...f, checkedAt } }
    })
  const old = '2026-11-20T00:00:00.000Z'

  it('the old verdict holds until the new answer', async () => {
    await save(old, facts(true))
    const get = vi.fn<GetJson>(async () => answer(false))
    const c = create(get)
    const first = await c.check(A)
    expect(first.facts).toEqual(facts(true))
    expect(first.retryIn).toBeGreaterThan(0)
    await vi.waitFor(async () => expect(await c.check(A)).toEqual({ facts: facts(false) }))
    expect(get).toHaveBeenCalledTimes(1)
    // the answer is given before the disk has it
    await vi.waitFor(async () => expect(await stored()).toMatchObject({ [A]: { short: false } }))
  })

  it.each([
    ['temporary', 503],
    ['final', 404]
  ])('a %s failure keeps the old verdict', async (_n, status) => {
    await save(old, facts(true))
    const get = failing(status)
    const c = create(get)
    await c.check(A)
    await vi.waitFor(() => expect(get).toHaveBeenCalledTimes(1))
    const again = await c.check(A)
    expect(again.facts).toEqual(facts(true))
    expect(again.retryIn === undefined).toBe(status === 404)
    expect(get).toHaveBeenCalledTimes(1)
    expect(await stored()).toMatchObject({ [A]: { short: true, checkedAt: old } })
  })

  it('not before, and not for official music', async () => {
    const get = vi.fn<GetJson>(async () => answer(false))
    await save(new Date(now - 29 * DAY).toISOString(), facts(true))
    expect(await create(get).check(A)).toEqual({ facts: facts(true) })
    await save(old, facts(false))
    expect(await create(get).check(A)).toEqual({ facts: facts(false) })
    expect(get).not.toHaveBeenCalled()
  })
})

describe('clearing the cache', () => {
  it('forgets the answers', async () => {
    const get = vi.fn<GetJson>(async () => answer(false))
    const c = create(get)
    await c.check(A)
    await c.clearing(() => rm(dir, { recursive: true, force: true, maxRetries: 5 }))
    await c.check(A)
    expect(get).toHaveBeenCalledTimes(2)
  })

  it('a check that was running does not bring the old answers back', async () => {
    let reply: (v: unknown) => void = () => {}
    const get = vi.fn<GetJson>(async () => answer(false))
    const c = create(get)
    await c.check(A)
    get.mockImplementationOnce(() => new Promise((r) => (reply = r)))
    const running = c.check(B)
    await vi.waitFor(() => expect(get).toHaveBeenCalledTimes(2))
    await c.clearing(() => rm(dir, { recursive: true, force: true, maxRetries: 5 }))
    reply(answer(true))
    expect(await running).toEqual({ facts: facts(true) })
    await c.check(C)
    expect(Object.keys(await stored())).toEqual([C])
  })

  it('a check that starts meanwhile waits for the removal; a failed removal is reported', async () => {
    const get = vi.fn<GetJson>(async () => answer(false))
    const c = create(get)
    await c.check(A)
    let fail: (e: Error) => void = () => {}
    const cleared = c.clearing(() => new Promise<void>((_, r) => (fail = r)))
    const during = c.check(B)
    await new Promise((r) => setTimeout(r, 20))
    expect(get).toHaveBeenCalledTimes(1)
    fail(new Error('busy'))
    await expect(cleared).rejects.toThrow('busy')
    expect(await during).toEqual({ facts: facts(false) })
  })
})

it.each(['', 'short', '../../etc/pas', 'GxT66LIBcE8x', 'GxT66LIB/E8', null, 5])(
  'refuses the id %s',
  async (id) => {
    const get = vi.fn<GetJson>(async () => answer(false))
    expect(await create(get).check(id as string)).toEqual({ facts: null })
    expect(get).not.toHaveBeenCalled()
  }
)
