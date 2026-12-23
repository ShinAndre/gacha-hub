import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as cheerio from 'cheerio'
import { knownNames } from '../../src/main/providers/known-names'
import {
  distinctNames,
  MISSING_NAME,
  orderTiers,
  readTextRows,
  requireClosed,
  requireEmptyTier,
  requireNames
} from '../../src/main/providers/tier-label'
import { GAME_DATA } from '../../src/shared/game-data'
import { resolveTier } from '../../src/shared/tiers'
import type { TierList } from '../../src/shared/types'

const warn = vi.spyOn(console, 'warn')
beforeEach(() => void warn.mockReset().mockImplementation(() => {}))
afterEach(() => void warn.mockReset())

const modes = (...names: string[]): TierList['modes'] => [
  {
    mode: 'Overall',
    tiers: ['S'],
    entries: names.map((sourceName) => ({ characterId: null, sourceName, tier: 'S' }))
  }
]

describe('requireNames', () => {
  it('logs one or two characters without a name and refuses more', () => {
    requireNames('X', modes('A'))
    expect(warn).not.toHaveBeenCalled()
    requireNames('X', modes('A', MISSING_NAME, MISSING_NAME))
    expect(warn).toHaveBeenCalledOnce()
    expect(() =>
      requireNames('X', [...modes(MISSING_NAME, MISSING_NAME), ...modes(MISSING_NAME)])
    ).toThrow(/X: 3 /)
  })
  it('two of them stay two entries', () => {
    const list = {
      source: 'X',
      sourceUrl: 'https://x.test',
      modes: modes(MISSING_NAME, MISSING_NAME)
    }
    expect(resolveTier(list, [], 'hsr').modes[0].entries).toHaveLength(2)
  })
})

describe('readTextRows', () => {
  const roster = [
    'Kafka',
    'Dr. Ratio',
    'March 7th',
    'Topaz & Numby',
    'Seele',
    'Blade',
    'Ember',
    'Dan Heng • Imbibitor Lunae'
  ]
  const known = knownNames(
    roster.map((name) => ({ id: name, game: 'hsr', name, rarity: 5, icon: '', art: '' })),
    GAME_DATA.hsr.aliases
  )
  const good = [
    ['S', 'Kafka, Dr. Ratio, March 7th'],
    ['A', 'Topaz & Numby, Kafka']
  ]
  const read = (
    row: string[],
    names: typeof known | undefined = known
  ): ReturnType<typeof readTextRows> => readTextRows('X', [...good, row], names)

  it('keeps names in other scripts, each counted, and ignores characters without width', () => {
    const { entries } = readTextRows('X', [['S', 'Лето, 能天使; \u200bKafka, \u200b']])
    expect(entries.map((e) => e.sourceName)).toEqual(['Лето', '能天使', 'Kafka'])
    expect(distinctNames(entries)).toBe(3)
  })

  it('splits the names and keeps the first tier of a name listed again; "-" is an empty tier', () => {
    const { tiers, entries } = readTextRows('X', [...good, ['B', '-'], ['', ''], []], known)
    expect(tiers).toEqual(['S', 'A'])
    expect(entries.map((e) => [e.sourceName, e.tier])).toEqual([
      ['Kafka', 'S'],
      ['Dr. Ratio', 'S'],
      ['March 7th', 'S'],
      ['Topaz & Numby', 'A']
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
  it.each(harmful.map((r) => [r.join(' | '), r]))(
    'throws for "%s", whose characters would be lost',
    (_, row) => {
      expect(() => read(row as string[])).toThrow(/X.*unreadable/)
    }
  )

  it('without a roster only a row with two or more items counts as characters', () => {
    const unknown = (row: string[]): unknown => readTextRows('X', [...good, row])
    expect(() => unknown(['Best', 'Seele, Blade'])).toThrow(/X.*unreadable/)
    expect(() => unknown(['Seele, Blade'])).toThrow(/X.*unreadable/)
    expect(() => unknown(['Note', 'Updated Weekly'])).not.toThrow()
  })

  it.each(harmful.map((r) => [r.join(' | '), r]))(
    'when accepted, skips and logs "%s"',
    (_, row) => {
      expect(readTextRows('X', [...good, row as string[]], known, () => true).entries).toHaveLength(
        4
      )
      expect(warn).toHaveBeenCalledOnce()
    }
  )
  it('never accepts a note without the roster', () => {
    expect(() =>
      readTextRows('X', [...good, ['Best', 'Seele, Blade']], undefined, () => true)
    ).toThrow(/unreadable/)
  })
  it('never accepts a tier with a blank cell', () => {
    expect(() => readTextRows('X', [...good, ['B', '']], known, () => true)).toThrow(/blank/)
  })

  it('a character is rated by a whole item, not by a word in another one', () => {
    const rows = [
      ['S', 'Kafka, Team of Seele'],
      ['Best', 'Seele']
    ]
    expect(() => readTextRows('X', rows, known)).toThrow(/X.*unreadable/)
  })

  it.each([['B', ''], ['B'], ['B', '', 'Seele']])(
    'throws when a tier has a blank cell',
    (...row) => {
      expect(() => read(row)).toThrow(/X.*"B".*blank/)
    }
  )
})

describe('orderTiers', () => {
  it('puts the tiers in the order of the scale; a mode with an unknown one keeps the order of the page', () => {
    const mode = (...tiers: string[]): TierList['modes'][number] => ({
      mode: 'M',
      tiers,
      entries: []
    })
    const sorted = orderTiers('hsr', 'Game8', [mode('A', 'SS', 'S+', 'S'), mode('SSS', 'A', 'SS')])
    expect(sorted.map((m) => m.tiers)).toEqual([
      ['SS', 'S+', 'S', 'A'],
      ['SSS', 'A', 'SS']
    ])
  })
})

describe('requireEmptyTier', () => {
  it('only a dash says that a tier is empty', () => {
    expect(() => requireEmptyTier('X', 'S', ' - ')).not.toThrow()
    expect(() => requireEmptyTier('X', 'S', ' ')).toThrow(/blank cell/)
    expect(() => requireEmptyTier('X', 'S', 'soon')).toThrow(/text instead/)
  })
})

describe('requireClosed', () => {
  const check = (html: string): void => {
    const $ = cheerio.load(html, { sourceCodeLocationInfo: true })
    requireClosed('X', $('table').get(0)!)
  }
  const whole =
    '<table title="a <table> b"><tr><td>S</td></tr><!-- <table> --><script>"<table>"</script></table>'
  it('accepts a closed table, whatever follows it', () => {
    check(whole)
    check(`${whole}<div title="<table>"></div><table><tr>`)
  })
  it.each([
    '<table><tr><td>S',
    '<table><tr><td>S</td></tr><table><tr></tr></table>',
    '<table><tr><td><table></td></tr></table>'
  ])('throws for %s', (html) => expect(() => check(html)).toThrow(/X.*cut off/))
})

describe('distinctNames', () => {
  it('counts a character once, and one without a name not at all', () => {
    expect(distinctNames(modes('Dr. Ratio', 'dr ratio', MISSING_NAME, 'Kafka')[0].entries)).toBe(2)
  })
})
