import { describe, expect, it } from 'vitest'
import {
  disagreementNotes,
  disagreements,
  OTHER_TIER,
  resolveTier,
  tierOrdinal,
  tierRows,
  unratedCharacters
} from '../../src/shared/tiers'
import type { Character, TierList } from '../../src/shared/types'

const ch = (id: string, name: string): Character => ({ id, game: 'hsr', name, rarity: 5, icon: '', art: '' })
const chars = [ch('1', 'Alpha'), ch('2', 'Beta'), ch('3', 'Gamma')]
const tl = (source: string, tiers: string[], entries: [string, string][]): TierList => ({
  source,
  sourceUrl: 'https://x.test',
  modes: [{ mode: 'Overall', tiers, entries: entries.map(([n, t]) => ({ characterId: null, sourceName: n, tier: t })) }]
})

describe('tierOrdinal', () => {
  it('maps both sources onto a common scale', () => {
    expect(tierOrdinal('hsr', 'Game8', 'SS')).toBe(tierOrdinal('hsr', 'Beebom', 'SS'))
    expect(tierOrdinal('hsr', 'Game8', 'S')).toBe(tierOrdinal('hsr', 'Beebom', 'S'))
    expect(tierOrdinal('hsr', 'Game8', 'S+')).toBeGreaterThan(tierOrdinal('hsr', 'Game8', 'S')!)
    expect(tierOrdinal('hsr', 'Game8', 'SS')).toBeGreaterThan(tierOrdinal('hsr', 'Game8', 'S+')!)
    expect(tierOrdinal('hsr', 'Beebom', 'D')).toBeLessThan(tierOrdinal('hsr', 'Beebom', 'C')!)
  })
  it('unknown source or tier -> null', () => {
    expect(tierOrdinal('hsr', 'Nope', 'S')).toBeNull()
    expect(tierOrdinal('hsr', 'Game8', 'Z')).toBeNull()
    expect(tierOrdinal('hsr', 'constructor', 'name')).toBeNull()
  })
  it('each game has its own scale', () => {
    expect(tierOrdinal('hsr', 'Game8', 'SS')).toBe(6)
    expect(tierOrdinal('zzz', 'Unknown', 'S')).toBeNull()
  })
})

describe('resolveTier', () => {
  it('fills characterId by name and leaves unmatched null', () => {
    const r = resolveTier(tl('Game8', ['S'], [['Alpha', 'S'], ['Unknown', 'S']]), chars, 'hsr')
    expect(r.modes[0].entries.map((e) => e.characterId)).toEqual(['1', null])
    expect(r.game).toBe('hsr')
  })
  it('keeps one entry per character and mode, with the best tier', () => {
    const wil = { ...chars[0], aliases: ['Splash Queen', 'Rose'] }
    const list = tl('Game8', ['S', 'A'], [['Splash Queen', 'A'], ['Beta', 'A'], ['Rose', 'S'], ['Alpha', 'A'], ['Nobody', 'S'], ['Nobody', 'A']])
    list.modes.push({ mode: 'DPS', tiers: ['A'], entries: [{ characterId: null, sourceName: 'Alpha', tier: 'A' }] })
    const [overall, dps] = resolveTier(list, [wil, chars[1]], 'hsr').modes
    expect(overall.entries).toEqual([
      { characterId: '2', sourceName: 'Beta', tier: 'A' },
      { characterId: '1', sourceName: 'Rose', tier: 'S', note: 'Rose' },
      { characterId: null, sourceName: 'Nobody', tier: 'S' },
      { characterId: null, sourceName: 'Nobody', tier: 'A' }
    ])
    expect(dps.entries).toEqual([{ characterId: '1', sourceName: 'Alpha', tier: 'A' }])
  })
  it('without a scale the order of the tiers on the page decides', () => {
    const r = resolveTier(tl('New', ['X', 'Y'], [['Alpha', '?'], ['Alpha', 'Y'], ['Alpha', 'X'], ['Alpha', 'Y']]), chars, 'zzz')
    expect(r.modes[0].entries.map((e) => e.tier)).toEqual(['X'])
  })
  it('drops the pictures of the host that does not allow them, also from an old cache', () => {
    const list = tl('Game8', ['S'], [['Nobody', 'S'], ['Other', 'S']])
    list.modes[0].entries[0].sourceIcon = 'https://img.game8.co/1/a.png/show'
    list.modes[0].entries[1].sourceIcon = 'https://x.test/a.png'
    const icons = resolveTier(list, chars, 'hsr').modes[0].entries.map((e) => e.sourceIcon)
    expect(icons).toEqual([undefined, 'https://x.test/a.png'])
  })
})

describe('disagreements', () => {
  const g8 = resolveTier(tl('Game8', ['SS', 'S+', 'S', 'A', 'B', 'C'], [['Alpha', 'SS'], ['Beta', 'S'], ['Gamma', 'A']]), chars, 'hsr')
  const bb = resolveTier(tl('Beebom', ['SS', 'S', 'A', 'B', 'C', 'D'], [['Alpha', 'A'], ['Beta', 'A'], ['Gamma', 'A']]), chars, 'hsr')
  it('flags gaps of 2+ levels only', () => {
    // Alpha SS(6) vs A(3): gap 3. Beta S(4) vs A(3): gap 1. Gamma equal.
    expect([...disagreements([g8, bb])]).toEqual(['1'])
  })
  it('uses the scale of the game of the list; without one it is Honkai Star Rail', () => {
    expect(disagreements([{ ...g8, game: 'zzz' }, { ...bb, game: 'zzz' }]).size).toBe(0)
    expect([...disagreements([{ ...g8, game: undefined }, { ...bb, game: undefined }])]).toEqual(['1'])
  })
  it('needs two lists', () => {
    expect(disagreements([g8]).size).toBe(0)
  })
})

describe('tierRows', () => {
  const mode = tl('Game8', ['SS', 'S', 'A'], [['Alpha', 'A'], ['Beta', 'T0'], ['Gamma', 'SS'], ['Delta', 'A']]).modes[0]
  it('keeps the declared order, drops empty rows and puts unknown labels last', () => {
    expect(tierRows(mode).map((r) => [r.tier, r.entries.map((e) => e.sourceName)])).toEqual([
      ['SS', ['Gamma']],
      ['A', ['Alpha', 'Delta']],
      [OTHER_TIER, ['Beta']]
    ])
  })
})

describe('disagreementNotes', () => {
  const g8 = resolveTier(tl('Game8', ['SS', 'A'], [['Alpha', 'SS'], ['Beta', 'A']]), chars, 'hsr')
  const bb = resolveTier(tl('Beebom', ['SS', 'A'], [['Alpha', 'A'], ['Beta', 'A']]), chars, 'hsr')
  it('gives the tier of every other list, only for disagreeing characters', () => {
    expect(disagreementNotes([g8, bb], 0)('1')).toBe('Beebom: A')
    expect(disagreementNotes([g8, bb], 1)('1')).toBe('Game8: SS')
    expect(disagreementNotes([g8, bb], 0)('2')).toBeUndefined()
    expect(disagreementNotes([g8], 0)('1')).toBeUndefined()
  })
})

describe('unratedCharacters', () => {
  it('lists characters absent from every tier list', () => {
    const g8 = resolveTier(tl('Game8', ['S'], [['Alpha', 'S']]), chars, 'hsr')
    expect(unratedCharacters(chars, [g8]).map((c) => c.id)).toEqual(['2', '3'])
  })
})
