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
    expect(tierOrdinal('Game8', 'SS')).toBe(tierOrdinal('Beebom', 'SS'))
    expect(tierOrdinal('Game8', 'S')).toBe(tierOrdinal('Beebom', 'S'))
    expect(tierOrdinal('Game8', 'S+')).toBeGreaterThan(tierOrdinal('Game8', 'S')!)
    expect(tierOrdinal('Game8', 'SS')).toBeGreaterThan(tierOrdinal('Game8', 'S+')!)
    expect(tierOrdinal('Beebom', 'D')).toBeLessThan(tierOrdinal('Beebom', 'C')!)
  })
  it('unknown source or tier -> null', () => {
    expect(tierOrdinal('Nope', 'S')).toBeNull()
    expect(tierOrdinal('Game8', 'Z')).toBeNull()
  })
})

describe('resolveTier', () => {
  it('fills characterId by name and leaves unmatched null', () => {
    const r = resolveTier(tl('Game8', ['S'], [['Alpha', 'S'], ['Unknown', 'S']]), chars)
    expect(r.modes[0].entries.map((e) => e.characterId)).toEqual(['1', null])
  })
})

describe('disagreements', () => {
  const g8 = resolveTier(tl('Game8', ['SS', 'S+', 'S', 'A', 'B', 'C'], [['Alpha', 'SS'], ['Beta', 'S'], ['Gamma', 'A']]), chars)
  const bb = resolveTier(tl('Beebom', ['SS', 'S', 'A', 'B', 'C', 'D'], [['Alpha', 'A'], ['Beta', 'A'], ['Gamma', 'A']]), chars)
  it('flags gaps of 2+ levels only', () => {
    // Alpha SS(6) vs A(3): gap 3. Beta S(4) vs A(3): gap 1. Gamma equal.
    expect([...disagreements([g8, bb])]).toEqual(['1'])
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
  const g8 = resolveTier(tl('Game8', ['SS', 'A'], [['Alpha', 'SS'], ['Beta', 'A']]), chars)
  const bb = resolveTier(tl('Beebom', ['SS', 'A'], [['Alpha', 'A'], ['Beta', 'A']]), chars)
  it('gives the tier of every other list, only for disagreeing characters', () => {
    expect(disagreementNotes([g8, bb], 0)('1')).toBe('Beebom: A')
    expect(disagreementNotes([g8, bb], 1)('1')).toBe('Game8: SS')
    expect(disagreementNotes([g8, bb], 0)('2')).toBeUndefined()
    expect(disagreementNotes([g8], 0)('1')).toBeUndefined()
  })
})

describe('unratedCharacters', () => {
  it('lists characters absent from every tier list', () => {
    const g8 = resolveTier(tl('Game8', ['S'], [['Alpha', 'S']]), chars)
    expect(unratedCharacters(chars, [g8]).map((c) => c.id)).toEqual(['2', '3'])
  })
})
