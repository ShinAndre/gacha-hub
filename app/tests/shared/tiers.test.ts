import { describe, expect, it } from 'vitest'
import { disagreements, resolveTier, tierOrdinal, unratedCharacters } from '../../src/shared/tiers'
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

describe('unratedCharacters', () => {
  it('lists characters absent from every tier list', () => {
    const g8 = resolveTier(tl('Game8', ['S'], [['Alpha', 'S']]), chars)
    expect(unratedCharacters(chars, [g8]).map((c) => c.id)).toEqual(['2', '3'])
  })
})
