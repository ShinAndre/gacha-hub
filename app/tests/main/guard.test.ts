import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readCache, writeCache } from '../../src/main/cache'
import { runProvider } from '../../src/main/refresh'
import type { Provider } from '../../src/main/providers/types'
import { CharacterListSchema, TierListSchema } from '../../src/shared/schemas'
import type { Character, TierList } from '../../src/shared/types'

let dir: string
const warn = vi.spyOn(console, 'warn')
beforeEach(async () => {
  warn.mockReset().mockImplementation(() => {})
  dir = await mkdtemp(join(tmpdir(), 'gh-guard-'))
})
afterEach(() => rm(dir, { recursive: true, force: true }))

const NOW = '2026-12-15T10:00:00.000Z'
const now = (): Date => new Date(NOW)
const names = (n: number, from = 0): string[] => Array.from({ length: n }, (_, i) => `Name ${i + from}`)
const character = (name: string): Character => ({ id: name, game: 'sp', name, rarity: 0, icon: '', art: '' })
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
  id: 'sp.tier.new', game: 'sp', kind: 'tier', label: 'New', sourceUrl: 'https://x.test', schema: TierListSchema, fetch: async () => data, ...over
})
const roster = (list: string[]): Provider<Character[]> => ({
  id: 'sp.characters', game: 'sp', kind: 'characters', label: 'New', sourceUrl: 'https://x.test', schema: CharacterListSchema, fetch: async () => list.map(character)
})
const save = (providerId: string, data: unknown, fetchedAt = '2026-12-14T10:00:00.000Z'): Promise<void> =>
  writeCache(dir, { providerId, sourceUrl: 'https://x.test', fetchedAt, data })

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
    expect((await runProvider(roster(names(17)), dir, now)).state).toMatchObject({ state: 'saved', error: expect.stringContaining('lost 3 ') })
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
    expect((await runProvider(tier(tierList(names(20).map((n) => n.toUpperCase().replace(' ', '-')))), dir, now)).state.state).toBe('fresh')
  })
  it('counts every mode by itself, also one that is gone', async () => {
    await save('sp.tier.new', tierList(names(100), names(10)))
    expect((await runProvider(tier(tierList(names(100), names(7))), dir, now)).state).toMatchObject({ state: 'saved', error: expect.stringContaining('lost 3 ') })
    expect((await runProvider(tier(tierList(names(100))), dir, now)).state).toMatchObject({ state: 'saved', error: expect.stringContaining('lost 10 ') })
    expect((await runProvider(tier(tierList(names(100), names(8))), dir, now)).state.state).toBe('fresh')
  })
  it.each([
    ['older than 7 days', '2026-12-08T09:59:59.000Z', 'fresh'],
    ['7 days old', '2026-12-08T10:00:00.000Z', 'saved'],
    ['dated in the future by a wrong clock', '2027-12-08T10:00:00.000Z', 'fresh'],
    ['without a readable date', 'yesterday', 'fresh']
  ])('against a copy %s', async (_, fetchedAt, state) => {
    await save('sp.tier.new', tierList(names(20)), fetchedAt)
    expect((await runProvider(tier(tierList(names(10))), dir, now)).state.state).toBe(state)
    expect(warn).toHaveBeenCalledTimes(state === 'fresh' ? 1 : 0)
  })
  it('without a saved copy is accepted', async () => {
    expect((await runProvider(tier(tierList(names(3))), dir, now)).state.state).toBe('fresh')
  })
})

describe('names of the saved roster', () => {
  it('reach the tier lists of the same game', async () => {
    const fetch = vi.fn(async () => tierList(names(3)))
    await runProvider(tier(tierList([]), { fetch }), dir, now)
    expect(fetch).toHaveBeenLastCalledWith(undefined, false)
    await save('sp.characters', [{ ...character('Red Rose'), aliases: ['Rosa'] }])
    await runProvider(tier(tierList([]), { fetch }), dir, now)
    expect(fetch).toHaveBeenLastCalledWith(new Map([['redrose', 'Red Rose'], ['rosa', 'Red Rose']]), false)
  })
  it.each([
    ['fresh', '2026-12-14T10:00:00.000Z', false],
    ['over 7 days old', '2026-12-08T09:59:59.000Z', true]
  ])('come with leniency only when the saved list is too old: %s', async (_, fetchedAt, lenient) => {
    await save('sp.tier.new', tierList(names(3)), fetchedAt)
    const fetch = vi.fn(async () => tierList(names(3)))
    await runProvider(tier(tierList([]), { fetch }), dir, now)
    expect(fetch).toHaveBeenLastCalledWith(undefined, lenient)
  })
})
