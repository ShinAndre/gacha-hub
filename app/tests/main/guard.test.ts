import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readCache, writeCache } from '../../src/main/cache'
import { runProvider } from '../../src/main/refresh'
import { readTextRows } from '../../src/main/providers/tier-label'
import type { Provider } from '../../src/main/providers/types'
import { CharacterListSchema, TierListSchema } from '../../src/shared/schemas'
import type { Character, TierList } from '../../src/shared/types'

let dir: string
const warn = vi.spyOn(console, 'warn')
beforeEach(async () => {
  warn.mockReset().mockImplementation(() => {})
  dir = await mkdtemp(join(tmpdir(), 'gh-guard-'))
})
afterEach(() => rm(dir, { recursive: true, force: true, maxRetries: 5 }))

const NOW = '2026-12-15T10:00:00.000Z'
const now = (): Date => new Date(NOW)
const names = (n: number, from = 0): string[] =>
  Array.from({ length: n }, (_, i) => `Name ${i + from}`)
const character = (name: string): Character => ({
  id: name,
  game: 'sp',
  name,
  rarity: 0,
  icon: '',
  art: ''
})
const tierList = (...modes: string[][]): TierList => ({
  source: 'New',
  sourceUrl: 'https://x.test',
  modes: modes.map((list, i) => ({
    mode: `Mode ${i}`,
    tiers: ['S'],
    entries: list.map((sourceName) => ({ characterId: null, sourceName, tier: 'S' }))
  }))
})
const tier = (data: TierList, over: Partial<Provider<TierList>> = {}): Provider<TierList> => ({
  id: 'sp.tier.new',
  game: 'sp',
  kind: 'tier',
  label: 'New',
  sourceUrl: 'https://x.test',
  schema: TierListSchema,
  fetch: async () => data,
  ...over
})
const roster = (list: string[]): Provider<Character[]> => ({
  id: 'sp.characters',
  game: 'sp',
  kind: 'characters',
  label: 'New',
  sourceUrl: 'https://x.test',
  schema: CharacterListSchema,
  fetch: async () => list.map(character)
})
const save = (
  providerId: string,
  data: unknown,
  fetchedAt = '2026-12-14T10:00:00.000Z'
): Promise<void> => writeCache(dir, { providerId, sourceUrl: 'https://x.test', fetchedAt, data })

describe('a new list that lost characters', () => {
  it('is refused: the saved one stays, with the reason', async () => {
    const old = tierList(names(60))
    await save('sp.tier.new', old)
    const r = await runProvider(tier(tierList(names(46))), dir, now)
    expect(r.data).toEqual(old)
    expect(r.state).toMatchObject({
      state: 'saved',
      fetchedAt: '2026-12-14T10:00:00.000Z',
      error: 'The new list lost 14 characters; showing the previous one',
      errorCode: 'layout'
    })
    expect((await readCache(dir, 'sp.tier.new', TierListSchema))?.data).toEqual(old)
  })
  it('works for rosters too', async () => {
    await save('sp.characters', names(20).map(character))
    expect((await runProvider(roster(names(17)), dir, now)).state).toMatchObject({
      state: 'saved',
      error: expect.stringContaining('lost 3 ')
    })
    expect((await runProvider(roster(names(18)), dir, now)).state.state).toBe('fresh')
  })
  it.each([
    ['2 of 10', 10, 8, 'fresh'],
    ['3 of 10', 10, 7, 'saved'],
    ['3 of 60, exactly 5%', 60, 57, 'fresh'],
    ['4 of 60', 60, 56, 'saved']
  ])('%s', async (_, before, after, state) => {
    await save('sp.tier.new', tierList(names(before)))
    expect((await runProvider(tier(tierList(names(after))), dir, now)).state.state).toBe(state)
  })
  it('counts names, not entries: new ones do not make up for lost ones, another spelling is no loss', async () => {
    await save('sp.tier.new', tierList(names(20)))
    expect((await runProvider(tier(tierList(names(20, 5))), dir, now)).state.state).toBe('saved')
    expect(
      (
        await runProvider(
          tier(tierList(names(20).map((n) => n.toUpperCase().replace(' ', '-')))),
          dir,
          now
        )
      ).state.state
    ).toBe('fresh')
  })
  it('counts every mode by itself, also one that is gone', async () => {
    await save('sp.tier.new', tierList(names(100), names(10)))
    expect((await runProvider(tier(tierList(names(100), names(7))), dir, now)).state).toMatchObject(
      { state: 'saved', error: expect.stringContaining('lost 3 ') }
    )
    expect((await runProvider(tier(tierList(names(100))), dir, now)).state).toMatchObject({
      state: 'saved',
      error: expect.stringContaining('lost 10 ')
    })
    expect((await runProvider(tier(tierList(names(100), names(8))), dir, now)).state.state).toBe(
      'fresh'
    )
  })
  it('counts characters: known under another name is no loss', async () => {
    await save(
      'sp.characters',
      names(10).map((n) => ({ ...character(n), aliases: [`Other ${n}`] }))
    )
    await save('sp.tier.new', tierList(names(10)))
    expect(
      (await runProvider(tier(tierList(names(10).map((n) => `Other ${n}`))), dir, now)).state.state
    ).toBe('fresh')
  })
  it('without a saved copy is accepted', async () => {
    expect((await runProvider(tier(tierList(names(3))), dir, now)).state.state).toBe('fresh')
  })
})

describe('names of the saved roster', () => {
  it('reach the tier lists of the same game', async () => {
    const fetch = vi.fn(async () => tierList(names(3)))
    await runProvider(tier(tierList([]), { fetch }), dir, now)
    expect(fetch).toHaveBeenLastCalledWith(undefined, expect.any(Function), expect.any(Function))
    await save('sp.characters', [{ ...character('Red Rose'), aliases: ['Rosa'] }])
    await runProvider(tier(tierList([]), { fetch }), dir, now)
    expect(fetch).toHaveBeenLastCalledWith(
      new Map([
        ['redrose', 'Red Rose'],
        ['rosa', 'Red Rose']
      ]),
      expect.any(Function),
      expect.any(Function)
    )
  })
})

describe('a refusal', () => {
  const at =
    (day: number, time = '10:00:00.000') =>
    (): Date =>
      new Date(`2026-12-${String(day).padStart(2, '0')}T${time}Z`)
  const short = tier(tierList(names(10)))
  const stateOf = async (p: Provider<TierList>, when: () => Date): Promise<string> =>
    (await runProvider(p, dir, when)).state.state
  const record = join('sp.tier.new.refusals.json')
  const readRecord = async (): Promise<unknown> =>
    JSON.parse(await readFile(join(dir, record), 'utf8'))

  it('lasts 7 days from the first one, however old the saved copy is', async () => {
    await save('sp.tier.new', tierList(names(20)), '2026-01-01T10:00:00.000Z')
    expect(await stateOf(short, at(10))).toBe('saved')
    expect(await stateOf(short, at(14))).toBe('saved')
    expect(await stateOf(short, at(17, '09:59:59.999'))).toBe('saved')
    expect(warn).not.toHaveBeenCalled()
    expect(await stateOf(short, at(17))).toBe('fresh')
    expect(warn).toHaveBeenCalledOnce()
  })
  it('needs three days on which it was seen: a week with the app closed does not count', async () => {
    await save('sp.tier.new', tierList(names(20)))
    for (const day of [1, 9, 9]) expect(await stateOf(short, at(day))).toBe('saved')
    expect(await readRecord()).toEqual({
      refusedSince: at(1)().toISOString(),
      refusedOn: ['2026-12-01', '2026-12-09'],
      acceptedNotes: []
    })
    expect(await stateOf(short, at(10))).toBe('fresh')
    expect(await readRecord()).toEqual({ refusedOn: [], acceptedNotes: [] })
  })
  it('does not count days in the future, from a wrong clock', async () => {
    await save('sp.tier.new', tierList(names(20)))
    await writeFile(
      join(dir, record),
      JSON.stringify({
        refusedSince: at(1)().toISOString(),
        refusedOn: ['2026-12-01', '2027-01-01'],
        acceptedNotes: []
      })
    )
    expect(await stateOf(short, at(9))).toBe('saved')
  })
  it('is forgotten after a good list, not after a failed download', async () => {
    await save('sp.tier.new', tierList(names(20)))
    const offline = tier(tierList([]), { fetch: async () => Promise.reject(new Error('offline')) })
    await stateOf(short, at(1))
    await stateOf(offline, at(3))
    expect(await readRecord()).toMatchObject({ refusedSince: at(1)().toISOString() })
    expect(await stateOf(tier(tierList(names(20))), at(4))).toBe('fresh')
    expect(await stateOf(short, at(9))).toBe('saved')
    expect(await stateOf(short, at(15))).toBe('saved')
    expect(await stateOf(short, at(16))).toBe('fresh')
  })
  it('dated in the future by a wrong clock starts again from now', async () => {
    await save('sp.tier.new', tierList(names(20)))
    await writeFile(
      join(dir, record),
      JSON.stringify({ refusedSince: '2027-12-08T10:00:00.000Z', acceptedNotes: [] })
    )
    expect(await stateOf(short, at(10))).toBe('saved')
    expect(await readRecord()).toMatchObject({ refusedSince: at(10)().toISOString() })
    await writeFile(
      join(dir, record),
      JSON.stringify({ refusedSince: '2027-12-08T10:00:00.000Z', acceptedNotes: [] })
    )
    expect(await stateOf(tier(tierList(names(20))), at(11))).toBe('fresh')
    expect(await readRecord()).toEqual({ refusedOn: [], acceptedNotes: [] })
  })
  it.each(['', '{', '[]', '{"refusedSince":"yesterday","acceptedNotes":[]}', '{"refusedSince":5}'])(
    'with the damaged record "%s" counts as the first',
    async (text) => {
      await save('sp.tier.new', tierList(names(20)))
      await writeFile(join(dir, record), text)
      expect(await stateOf(short, at(10))).toBe('saved')
      expect(await readRecord()).toEqual({
        refusedSince: at(10)().toISOString(),
        refusedOn: ['2026-12-10'],
        acceptedNotes: []
      })
    }
  )
  it('writes no record when nothing was ever refused', async () => {
    await stateOf(short, at(10))
    await expect(readRecord()).rejects.toThrow()
  })

  describe('of a note', () => {
    const known = [character('Kafka'), character('Seele')]
    const noted = (...notes: string[]): Provider<TierList> =>
      tier(tierList([]), {
        fetch: async (k, acceptNote) => {
          const rows = [['S', 'Name 1'], ...notes.map((n) => ['Note', n])]
          return {
            ...tierList([]),
            modes: [{ mode: 'Overall', ...readTextRows('New', rows, k, acceptNote) }]
          }
        }
      })
    it('ends after 7 days, also without a saved list, and for that note never starts again', async () => {
      await save('sp.characters', known)
      expect(await stateOf(noted('Kafka coming soon'), at(1))).toBe('error')
      expect(await stateOf(noted('Kafka coming soon'), at(4))).toBe('error')
      expect(await stateOf(noted('Kafka coming soon'), at(8))).toBe('fresh')
      expect(await stateOf(noted('Kafka coming  SOON'), at(9))).toBe('fresh')
      expect(await stateOf(tier(tierList(['Name 1'])), at(10))).toBe('fresh')
      expect(await stateOf(noted('Kafka coming soon'), at(11))).toBe('fresh')
      expect(await stateOf(noted('Kafka coming soon', 'Seele coming soon'), at(12))).toBe('saved')
      expect(await stateOf(noted('Kafka coming soon'), at(13))).toBe('fresh')
    })
  })
})
