import { describe, expect, it } from 'vitest'
import { categoriesOf, categoryOf, namesWithCategory } from '../../src/shared/roles'
import type { Character, GameId, TierList } from '../../src/shared/types'

const who = (game: GameId, name: string, more: Partial<Character> = {}): Character => ({
  id: name,
  game,
  name,
  rarity: 5,
  icon: 'i',
  art: 'a',
  ...more
})
const list = (modes: Record<string, string[]>): TierList => ({
  source: 'S',
  sourceUrl: 'https://s.example',
  modes: Object.entries(modes).map(([mode, ids]) => ({
    mode,
    tiers: ['S'],
    entries: ids.map((id) => ({ characterId: id, sourceName: id, tier: 'S' }))
  }))
})
const of = (c: Character, ...tiers: TierList[]): string[] | undefined =>
  categoriesOf([c], tiers).get(c.id)

describe('categories', () => {
  it('come from the class', () => {
    expect(of(who('zzz', 'Anby', { path: 'Stun' }))).toEqual(['Control'])
    expect(of(who('ak', 'Aak', { path: 'Medic' }))).toEqual(['Healer'])
    expect(of(who('czn', 'Haru', { path: 'Striker' }))).toEqual(['DPS'])
  })
  it('of one whose class does not say it, from what was read of them', () => {
    expect(of(who('hsr', 'Pela', { path: 'Warlock' }))).toEqual(['Control'])
    expect(of(who('hsr', 'Acheron', { path: 'Warlock' }))).toEqual(['DPS'])
    expect(of(who('hsr', 'Hyacine', { path: 'Memory' }))).toEqual(['Healer'])
    expect(
      of(who('lc', 'The Pequod Captain Ishmael', { path: 'Ishmael' }))?.length
    ).toBeGreaterThan(0)
    expect(of(who('x-another-eden', 'Riica', { path: 'Patriarch' }))).toEqual(['Support', 'Healer'])
    expect(of(who('x-another-eden', 'Soira'))).toEqual(['Tank', 'Support'])
    expect(of(who('x-another-eden', 'Strawboy (Heal)'))).toEqual(['Support', 'Healer'])
    expect(of(who('x-another-eden', 'Strawboy (Slash)'))).toEqual(['DPS'])
  })
  it('of somebody new, from the parts of the tier lists', () => {
    const tiers = list({ Overall: ['New'], 'Sub-DPS': ['New'], Supports: ['Other'] })
    expect(of(who('sp', 'New', { path: 'Hero' }), tiers)).toEqual(['DPS'])
    expect(of(who('sp', 'Other', { path: 'Hero' }), tiers)).toEqual(['Support'])
  })
  it('of Endfield the tier list says more than the class', () => {
    const guard = who('ef', 'A', { path: 'Guard' })
    expect(of(guard, list({ Support: ['A'], DPS: ['A'] }))).toEqual(['DPS', 'Support'])
    expect(of(guard)).toEqual(['DPS'])
  })
  it('of an added game, from the words of its source', () => {
    expect(of(who('x-another-gacha', 'A', { path: 'Striker', role: 'Support' }))).toEqual([
      'Support'
    ])
    expect(of(who('x-echocalypse', 'A', { path: 'Healing' }))).toEqual(['Healer'])
    expect(of(who('x-another-eden', 'A', { path: 'Offensive Support' }))).toEqual(['Support'])
  })
  it('of OUTERPLANE, from the words of Outerpedia', () => {
    const as = (role: string): ReturnType<typeof of> => of(who('op', 'A', { path: 'Ranger', role }))
    expect(['DPS', 'Support', 'Sustain', 'Tank'].map(as)).toEqual([
      ['DPS'],
      ['Support'],
      ['Healer'],
      ['Tank']
    ])
  })
  it('are not made up', () => {
    expect(of(who('lc', 'New', { path: 'Faust' }))).toEqual([])
    expect(of(who('x-another-eden', 'A', { path: 'Phalanx' }))).toEqual([])
    expect(of(who('x-another-eden', 'A'))).toEqual([])
    expect(categoryOf('Overall')).toBeUndefined()
  })
  it('nobody is written twice in the same list', () => {
    for (const game of ['hsr', 'sp'] as const)
      expect(new Set(namesWithCategory(game)).size).toBe(namesWithCategory(game).length)
    // everybody of Another Eden whom its source leaves without a role, some with two categories
    expect(new Set(namesWithCategory('x-another-eden')).size).toBe(137)
  })
})
