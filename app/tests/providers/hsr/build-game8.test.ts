import { mkdtemp, rm } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import {
  hsrBuildIndexGame8,
  parseGame8Build,
  parseGame8BuildIndex,
  requireBuildIndex
} from '../../../src/main/providers/hsr/build-game8'
import { parseCharacters } from '../../../src/main/providers/hsr/characters'
import { providersFor } from '../../../src/main/providers/registry'
import type { Provider } from '../../../src/main/providers/types'
import { createHandlers } from '../../../src/main/ipc'
import { writeCache } from '../../../src/main/cache'
import { HttpError } from '../../../src/main/http'
import { buildVariants } from '../../../src/shared/builds'
import { HSR_ALIASES, matchCharacter } from '../../../src/shared/names'
import { BuildSchema } from '../../../src/shared/schemas'

const fx = (n: string): string => readFileSync(join(__dirname, '../../../fixtures/hsr', n), 'utf8')
const indexHtml = fx('game8-builds-index.html')
const kafkaHtml = fx('game8-kafka.html')
const chars = parseCharacters(JSON.parse(fx('characters.json')))
const index = parseGame8BuildIndex(indexHtml)
const KAFKA_URL = 'https://game8.co/games/Honkai-Star-Rail/archives/405755'

describe('parseGame8BuildIndex', () => {
  it('maps source names to absolute character page urls', () => {
    expect(Object.keys(index).length).toBeGreaterThanOrEqual(20)
    expect(index['Kafka']).toBe(KAFKA_URL)
    for (const u of Object.values(index))
      expect(u).toMatch(/^https:\/\/game8\.co\/games\/Honkai-Star-Rail\/archives\/[\w-]+$/)
  })
  it('an entry matches Kafka (1005)', () => {
    const hit = Object.keys(index).find((n) => matchCharacter(n, chars, HSR_ALIASES)?.id === '1005')
    expect(hit).toBeDefined()
  })
  it('returns {} on html without the table', () => {
    expect(parseGame8BuildIndex('<html></html>')).toEqual({})
  })
})

describe('parseGame8Build (Kafka)', () => {
  const b = parseGame8Build(kafkaHtml, '1005', KAFKA_URL)
  it('is schema-valid with source info', () => {
    expect(BuildSchema.safeParse(b).success).toBe(true)
    expect(b.characterId).toBe('1005')
    expect(b.source).toBe('Game8')
    expect(b.sourceUrl).toBe(KAFKA_URL)
  })
  it('reads light cones, sets, planars', () => {
    expect(b.weapons).toContain('Patience Is All You Need')
    expect(b.sets.length).toBeGreaterThanOrEqual(1)
    expect(b.sets).toContain('Eagle of Twilight Line')
    expect(b.planars).toContain('Lushaka, the Sunken Seas')
    expect(new Set(b.weapons).size).toBe(b.weapons.length)
  })
  it('reads main stats with page labels', () => {
    for (const k of ['Body', 'Feet', 'Planar Sphere', 'Link Rope'])
      expect(Object.keys(b.mainStats)).toContain(k)
    expect(b.mainStats['Feet']).toBe('SPD')
    expect(b.subStats.length).toBeGreaterThanOrEqual(3)
  })
  it('reads skill priority, teams, summary, date', () => {
    expect(b.skillPriority).toMatch(/Skill/)
    expect(b.teams.length).toBeGreaterThanOrEqual(1)
    expect(b.teams[0].members).toContain('Kafka')
    expect(b.teams.some((t) => t.members.includes('Hysilens'))).toBe(true)
    expect(b.summary.length).toBeGreaterThan(0)
    expect(b.summary.length).toBeLessThan(600)
    expect(b.sourceUpdated).toBe('2026-11-26T06:01:57.000Z')
  })
  it('has one variant per page build, not merged', () => {
    expect(b.variants).toHaveLength(2)
    expect(b.variants[0].name).toBe('DoT Support')
    expect(b.variants[1].name).toBe('DoT DPS')
    for (const v of b.variants)
      expect(
        v.sets.includes('Eagle of Twilight Line') && v.sets.includes('Prisoner in Deep Confinement')
      ).toBe(false)
    expect(b.variants[1].planars).toContain('Revelry by the Sea')
    expect(b.variants[1].mainStats['Link Rope']).toBe('ATK%')
    expect(b.sets).toEqual(b.variants[0].sets)
    expect(b.mainStats).toEqual(b.variants[0].mainStats)
    expect(b.weapons).toEqual(b.variants[0].weapons)
  })
  it('html without build section gives empty fields, no throw', () => {
    const e = parseGame8Build('<html><body><p>nothing</p></body></html>', '1005', KAFKA_URL)
    expect(e).toMatchObject({
      weapons: [],
      sets: [],
      planars: [],
      mainStats: {},
      subStats: [],
      skillPriority: null,
      teams: [],
      summary: '',
      variants: []
    })
    expect(e.sourceUpdated).toBeUndefined()
    expect(BuildSchema.safeParse(e).success).toBe(true)
  })
})

describe('hsrBuildIndexGame8', () => {
  it('is registered for hsr and refuses an index with too few entries', async () => {
    expect(hsrBuildIndexGame8.id).toBe('hsr.buildindex.game8')
    expect(providersFor('hsr').map((p) => p.id)).toContain('hsr.buildindex.game8')
    expect(hsrBuildIndexGame8.schema.safeParse(index).success).toBe(true)
    expect(requireBuildIndex(index)).toBe(index)
    expect(() => requireBuildIndex(Object.fromEntries(Object.entries(index).slice(0, 69)))).toThrow(
      /69 build pages/
    )
  })
  it('keeps every page of the site, also one without a number, and no other site', () => {
    const row = (name: string, href: string): string =>
      `<tr><td><a class="a-link" href="${href}">${name}</a></td><td>-</td></tr>`
    const html = `<table><tr><th>Character </th><th>Build</th></tr>${row('Boothill', '/games/x/archives/Boothill-Best-Builds')}${row('Bad', '//evil.test/archives/1')}</table>`
    expect(parseGame8BuildIndex(html)).toEqual({
      Boothill: 'https://game8.co/games/x/archives/Boothill-Best-Builds'
    })
  })
  it('refuses an index that is cut off, even with enough entries', async () => {
    const rows = Array.from(
      { length: 80 },
      (_, i) =>
        `<tr><td><a class="a-link" href="/games/x/archives/${i}">Name ${i}</a></td><td>-</td></tr>`
    )
    const html = `<html><table><tr><th>Character </th><th>Build</th></tr>${rows.join('')}`
    const answer = (body: string): unknown =>
      vi.stubGlobal('fetch', async () => new Response(body, { status: 200 }))
    answer(html)
    await expect(hsrBuildIndexGame8.fetch()).rejects.toThrow(/Game8.*cut off/)
    answer(`${html}</table></html>`)
    expect(Object.keys(await hsrBuildIndexGame8.fetch())).toHaveLength(80)
    vi.unstubAllGlobals()
  })
})

describe('getBuild', () => {
  let dir = ''
  afterEach(async () => {
    if (dir) await rm(dir, { recursive: true, force: true, maxRetries: 5 })
  })
  const make = async (
    fetchText: (u: string) => Promise<string>,
    seed = true,
    over: Partial<Parameters<typeof createHandlers>[0]> = {}
  ): Promise<ReturnType<typeof createHandlers>> => {
    dir = await mkdtemp(join(tmpdir(), 'gh-build-'))
    const cacheDir = join(dir, 'data')
    if (seed) {
      const at = '2026-12-01T00:00:00.000Z'
      await writeCache(cacheDir, {
        providerId: 'hsr.characters',
        sourceUrl: 'x',
        fetchedAt: at,
        data: chars
      })
      await writeCache(cacheDir, {
        providerId: 'hsr.buildindex.game8',
        sourceUrl: 'x',
        fetchedAt: at,
        data: index
      })
    }
    return createHandlers(
      { userData: dir, getWindow: () => null, providers: [], fetchText, ...over },
      async () => {}
    )
  }
  it('unknown game: error, no network', async () => {
    const f = vi.fn()
    const h = await make(f)
    const r = await h.getBuild('zzz' as never, '1005')
    expect(r.state.state).toBe('error')
    expect(r.state.error).toMatch(/not available/)
    expect((await h.getBuild('arknights' as never, '1005')).state.error).toMatch(/not available/)
    expect(f).not.toHaveBeenCalled()
  })
  it('unknown characterId: error, no network', async () => {
    const f = vi.fn()
    const h = await make(f)
    const r = await h.getBuild('hsr', 'nope')
    expect(r.state.state).toBe('error')
    expect(r.data).toBeNull()
    expect(f).not.toHaveBeenCalled()
  })
  it('asks the source once per refresh and gives the same answer again', async () => {
    const f = vi.fn().mockResolvedValue(kafkaHtml)
    const h = await make(f)
    const r1 = await h.getBuild('hsr', '1005')
    expect(f).toHaveBeenCalledWith(KAFKA_URL)
    expect(r1.state.state).toBe('fresh')
    expect(r1.state.label).toBe('Game8')
    expect(r1.data?.weapons).toContain('Patience Is All You Need')
    const r2 = await h.getBuild('hsr', '1005')
    expect(f).toHaveBeenCalledTimes(1)
    expect(r2).toEqual(r1)
  })
  it('the copy on disk is there at once, without asking the source', async () => {
    const f = vi.fn().mockResolvedValue(kafkaHtml)
    const h = await make(f)
    // no roster has been shown: nothing to open
    expect(await h.getSavedBuild('hsr', '1005')).toBeNull()
    const { data } = await h.getBuild('hsr', '1005')
    const provider: Provider<unknown> = {
      id: 'hsr.characters',
      game: 'hsr',
      kind: 'characters',
      label: 'X',
      sourceUrl: 'https://x.test',
      schema: z.any(),
      fetch: async () => chars
    }
    const later = createHandlers(
      {
        userData: dir,
        getWindow: () => null,
        providers: [provider],
        fetchText: f,
        fetchBuf: async () => Promise.reject(new Error('offline'))
      },
      async () => {}
    )
    await later.refreshAll()
    f.mockClear()
    expect(await later.getSavedBuild('hsr', '1005')).toMatchObject({
      state: { state: 'saved' },
      data
    })
    expect(await later.getSavedBuild('hsr', '../settings')).toBeNull()
    expect(f).not.toHaveBeenCalled()
  })
  it('a refused update is still told when the page is opened again', async () => {
    const f = vi.fn().mockRejectedValue(new HttpError('HTTP 403', KAFKA_URL, 403))
    const h = await make(f)
    const r1 = await h.getBuild('hsr', '1005')
    expect(r1.state.errorCode).toBe('refused')
    expect(await h.getBuild('hsr', '1005')).toEqual(r1)
    expect(f).toHaveBeenCalledTimes(1)
  })
  it('after "Clear cache" the sources are read again and the build can be opened', async () => {
    const f = vi.fn().mockResolvedValue(kafkaHtml)
    const provider = (id: string, data: unknown): Provider<unknown> => ({
      id,
      game: 'hsr',
      kind: 'characters',
      label: 'X',
      sourceUrl: 'https://x.test',
      schema: z.any(),
      fetch: async () => {
        await new Promise((r) => setTimeout(r, 20))
        return data
      }
    })
    const providers = [provider('hsr.characters', chars), provider('hsr.buildindex.game8', index)]
    const h = await make(f, false, {
      providers,
      fetchBuf: async () => Promise.reject(new Error('offline'))
    })
    void h.refreshAll()
    // opened while the sources are still arriving
    expect((await h.getBuild('hsr', '1005')).state.state).toBe('fresh')
    for (const running of [false, true]) {
      if (running) void h.refreshAll()
      await h.clearCache()
      expect((await h.getBuild('hsr', '1005')).state.state).toBe('fresh')
    }
    expect(f).toHaveBeenCalledTimes(3)
  })
  it('failed fetch keeps previous cache and returns it as saved', async () => {
    const f = vi.fn().mockResolvedValueOnce(kafkaHtml)
    const h = await make(f)
    const ok = await h.getBuild('hsr', '1005')
    // new launch: fresh handlers, same userData
    f.mockRejectedValueOnce(new HttpError('HTTP 403', KAFKA_URL, 403))
    const h2 = createHandlers(
      { userData: dir, getWindow: () => null, providers: [], fetchText: f },
      async () => {}
    )
    const r = await h2.getBuild('hsr', '1005')
    expect(r.state.state).toBe('saved')
    expect(r.state.fetchedAt).toBe(ok.state.fetchedAt)
    expect(r.state.error).toBeTruthy()
    expect(r.data?.weapons).toContain('Patience Is All You Need')
  })
  it('a saved build is checked: one from before variants opens, a broken one is not used', async () => {
    const h = await make(vi.fn().mockRejectedValue(new HttpError('HTTP 403', KAFKA_URL, 403)))
    const { variants, ...old } = parseGame8Build(kafkaHtml, '1005', KAFKA_URL)
    const save = (data: unknown): Promise<void> =>
      writeCache(join(dir, 'data'), {
        providerId: 'hsr.build.1005',
        sourceUrl: KAFKA_URL,
        fetchedAt: '2026-12-01T00:00:00.000Z',
        data
      })
    await save({ ...old, weapons: 'one' })
    expect(await h.getBuild('hsr', '1005')).toMatchObject({ state: { state: 'error' }, data: null })
    await save(old)
    await h.refreshAll()
    const r = await h.getBuild('hsr', '1005')
    expect(r.state.state).toBe('saved')
    expect(buildVariants(r.data!)[0].weapons).toEqual(variants[0].weapons)
  })
  it('a build that cannot be saved is shown, now and when it is opened again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const h = await make(async () => kafkaHtml, true, {
      writeCache: async () => Promise.reject(new Error('disk full'))
    })
    for (let i = 0; i < 2; i++) expect((await h.getBuild('hsr', '1005')).state.state).toBe('fresh')
    vi.restoreAllMocks()
  })
  it('failed fetch with no cache: error', async () => {
    const f = vi.fn().mockRejectedValue(new HttpError('HTTP 403', KAFKA_URL, 403))
    const h = await make(f)
    const r = await h.getBuild('hsr', '1005')
    expect(r.state.state).toBe('error')
    expect(r.data).toBeNull()
  })
  it('character without Game8 page: error "No build on Game8 yet"', async () => {
    const f = vi.fn()
    const h = await make(f)
    const other = chars.find(
      (c) => !Object.keys(index).some((n) => matchCharacter(n, [c], HSR_ALIASES))
    )
    expect(other).toBeDefined()
    const r = await h.getBuild('hsr', other!.id)
    expect(r.state.state).toBe('error')
    expect(r.state.error).toBe('No build on Game8 yet')
    expect(f).not.toHaveBeenCalled()
  })
  it('concurrent calls share one download', async () => {
    const f = vi.fn().mockResolvedValue(kafkaHtml)
    const h = await make(f)
    const [a, b] = await Promise.all([h.getBuild('hsr', '1005'), h.getBuild('hsr', '1005')])
    expect(f).toHaveBeenCalledTimes(1)
    expect(a.data).toEqual(b.data)
  })
  it('network error or 5xx allows retry, with the real message; 404 does not', async () => {
    const f = vi
      .fn()
      .mockRejectedValueOnce(new Error('ECONNRESET boom'))
      .mockRejectedValueOnce(new HttpError('HTTP 503', KAFKA_URL, 503))
      .mockResolvedValueOnce(kafkaHtml)
    const h = await make(f)
    const r1 = await h.getBuild('hsr', '1005')
    expect(r1.state.state).toBe('error')
    expect(r1.state.error).toMatch(/ECONNRESET boom/)
    expect((await h.getBuild('hsr', '1005')).state.error).toMatch(/503/)
    expect((await h.getBuild('hsr', '1005')).state.state).toBe('fresh')
    expect(f).toHaveBeenCalledTimes(3)
    const f2 = vi.fn().mockRejectedValue(new HttpError('HTTP 404', KAFKA_URL, 404))
    const h2 = await make(f2)
    await h2.getBuild('hsr', '1005')
    await h2.getBuild('hsr', '1005')
    expect(f2).toHaveBeenCalledTimes(1)
  })
  it('page without build section keeps the cache and returns it as saved', async () => {
    const f = vi.fn().mockResolvedValueOnce(kafkaHtml)
    const h = await make(f)
    const ok = await h.getBuild('hsr', '1005')
    f.mockResolvedValueOnce('<html><body><p>new layout</p></body></html>')
    const h2 = createHandlers(
      { userData: dir, getWindow: () => null, providers: [], fetchText: f },
      async () => {}
    )
    const r = await h2.getBuild('hsr', '1005')
    expect(r.state.state).toBe('saved')
    expect(r.state.fetchedAt).toBe(ok.state.fetchedAt)
    expect(r.state.error).toMatch(/layout/)
    expect(r.data).toEqual(ok.data)
  })
  it('a page that is cut off is no build, and a later call asks again', async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(kafkaHtml.slice(0, kafkaHtml.lastIndexOf('</html>')))
      .mockResolvedValueOnce(kafkaHtml)
    const h = await make(f)
    expect((await h.getBuild('hsr', '1005')).state.error).toMatch(/cut off/)
    expect((await h.getBuild('hsr', '1005')).state.state).toBe('fresh')
  })
  it('no characters cache: error, no network', async () => {
    const f = vi.fn()
    const h = await make(f, false)
    const r = await h.getBuild('hsr', '1005')
    expect(r.state.state).toBe('error')
    expect(f).not.toHaveBeenCalled()
  })
})
