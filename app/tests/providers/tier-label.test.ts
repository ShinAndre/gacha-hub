import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { knownNames } from '../../src/main/providers/known-names'
import {
  distinctNames,
  MISSING_NAME,
  orderTiers,
  readTextRows,
  requireNames,
  requireWholeTables
} from '../../src/main/providers/tier-label'
import { GAME_DATA } from '../../src/shared/game-data'
import { resolveTier } from '../../src/shared/tiers'
import type { TierList } from '../../src/shared/types'

const warn = vi.spyOn(console, 'warn')
beforeEach(() => void warn.mockReset().mockImplementation(() => {}))
afterEach(() => void warn.mockReset())

const modes = (...names: string[]): TierList['modes'] => [
  { mode: 'Overall', tiers: ['S'], entries: names.map((sourceName) => ({ characterId: null, sourceName, tier: 'S' })) }
]

describe('requireNames', () => {
  it('logs one or two characters without a name and refuses more', () => {
    requireNames('X', modes('A'))
    expect(warn).not.toHaveBeenCalled()
    requireNames('X', modes('A', MISSING_NAME, MISSING_NAME))
    expect(warn).toHaveBeenCalledOnce()
    expect(() => requireNames('X', [...modes(MISSING_NAME, MISSING_NAME), ...modes(MISSING_NAME)])).toThrow(/X: 3 /)
  })
  it('two of them stay two entries', () => {
    const list = { source: 'X', sourceUrl: 'https://x.test', modes: modes(MISSING_NAME, MISSING_NAME) }
    expect(resolveTier(list, [], 'hsr').modes[0].entries).toHaveLength(2)
  })
})

describe('readTextRows', () => {
  const roster = ['Kafka', 'Dr. Ratio', 'March 7th', 'Topaz & Numby', 'Seele', 'Blade', 'Ember', 'Dan Heng • Imbibitor Lunae']
  const known = knownNames(
    roster.map((name) => ({ id: name, game: 'hsr', name, rarity: 5, icon: '', art: '' })),
    GAME_DATA.hsr.aliases
  )
  const good = [['S', 'Kafka, Dr. Ratio, March 7th'], ['A', 'Topaz & Numby, Kafka']]
  const read = (row: string[], names: typeof known | undefined = known): ReturnType<typeof readTextRows> =>
    readTextRows('X', [...good, row], names)

  it('splits the names and keeps the first tier of a name listed again; "-" is an empty tier', () => {
    const { tiers, entries } = readTextRows('X', [...good, ['B', '-'], ['', ''], []], known)
    expect(tiers).toEqual(['S', 'A'])
    expect(entries.map((e) => [e.sourceName, e.tier])).toEqual([
      ['Kafka', 'S'], ['Dr. Ratio', 'S'], ['March 7th', 'S'], ['Topaz & Numby', 'A']
    ])
  })

  const harmless = [
    ['Note', 'Updated Weekly'],
    ['Last Updated', 'December 12, 2026'],
    ['Version', '4.1'],
    ['Author', 'John Smith'],
    ['', 'Advertisement'],
    ['TBD', 'TBD'],
    ['Unranked', 'N/A'],
    ['Total', '91'],
    ['Legend', 'S = Best, A = Good'],
    ['Tier', 'Characters'],
    ['Ratings change, often'],
    ['Changes', 'Kafka, March 7th and others moved up'],
    ['A', 'Kafka', 'updated']
  ]
  it.each(harmless.map((r) => [r.join(' | '), r]))('skips and logs "%s"', (_, row) => {
    expect(read(row as string[]).entries).toHaveLength(4)
    expect(warn).toHaveBeenCalledOnce()
  })

  const harmful = [
    ['Best', 'seele, blade'],
    ['Best', 'Seele, moved up'],
    ['Best', 'Seele'],
    ['', 'Kafka, Seele'],
    ['Top', 'Kafka - best with team, Seele - best with team'],
    ['Best', 'imbibitor lunae'],
    ['Seele, Blade'],
    ['A', 'Kafka', 'Seele'],
    ['Best', 'x', 'Blade']
  ]
  it.each(harmful.map((r) => [r.join(' | '), r]))('throws for "%s", whose characters would be lost', (_, row) => {
    expect(() => read(row as string[])).toThrow(/X.*unreadable/)
  })

  it('without a roster only a row with two or more items counts as characters', () => {
    const unknown = (row: string[]): unknown => readTextRows('X', [...good, row])
    expect(() => unknown(['Best', 'Seele, Blade'])).toThrow(/X.*unreadable/)
    expect(() => unknown(['Seele, Blade'])).toThrow(/X.*unreadable/)
    expect(() => unknown(['Note', 'Updated Weekly'])).not.toThrow()
  })

  it.each(harmful.map((r) => [r.join(' | '), r]))('when lenient, skips and logs "%s"', (_, row) => {
    expect(readTextRows('X', [...good, row as string[]], known, true).entries).toHaveLength(4)
    expect(warn).toHaveBeenCalledOnce()
  })
  it('stays strict without the roster when lenient', () => {
    expect(() => readTextRows('X', [...good, ['Best', 'Seele, Blade']], undefined, true)).toThrow(/unreadable/)
  })
  it('stays strict about a tier with a blank cell when lenient', () => {
    expect(() => readTextRows('X', [...good, ['B', '']], known, true)).toThrow(/blank/)
  })

  it.each([['B', ''], ['B'], ['B', '', 'Seele']])('throws when a tier has a blank cell', (...row) => {
    expect(() => read(row)).toThrow(/X.*"B".*blank/)
  })
})

describe('orderTiers', () => {
  it('puts the tiers in the order of the scale, unknown ones last', () => {
    const [mode] = orderTiers('hsr', 'Game8', [{ mode: 'M', tiers: ['A', '?', 'SS', 'S+', 'S'], entries: [] }])
    expect(mode.tiers).toEqual(['SS', 'S+', 'S', 'A', '?'])
  })
})

describe('requireWholeTables', () => {
  it('throws when a table is not closed, whatever scripts and comments contain', () => {
    const page = '<table><tr></tr></table><script>"<table>"</script><!-- <table> -->'
    expect(() => requireWholeTables('X', page)).not.toThrow()
    expect(() => requireWholeTables('X', `${page}<TABLE class="a"><tr>`)).toThrow(/X.*2.*1/)
  })
})

describe('distinctNames', () => {
  it('counts a character once, and one without a name not at all', () => {
    expect(distinctNames(modes('Dr. Ratio', 'dr ratio', MISSING_NAME, 'Kafka')[0].entries)).toBe(2)
  })
})
