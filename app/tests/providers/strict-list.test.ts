import { describe, expect, it } from 'vitest'
import { readGame8Tables } from '../../src/main/providers/game8-tier'
import { distinctNames, orderTiers, prepareGame8Page, requireEmptyTier } from '../../src/main/providers/strict-list'
import type { TierEntry } from '../../src/shared/types'

const entry = (sourceName: string, tier = 'S'): TierEntry => ({ characterId: null, sourceName, tier })
const TABLES = [{ header: /^Best Characters$/, mode: 'Overall', nameFromAlt: (alt: string) => alt }]
const page = (cell: string): string =>
  `<table><tr><th>Best Characters</th></tr><tr><th>S Tier</th><td>${cell}</td></tr></table>`

describe('strict lists', () => {
  it('a link with several pictures is one character, named by the first with a text', () => {
    const cell = '<a><img alt=""><img alt="Rex"><img alt="NEW"></a><a><img alt=""></a>'
    const [mode] = readGame8Tables(prepareGame8Page(page(cell), TABLES), TABLES)
    expect(mode.entries.map((e) => e.sourceName)).toEqual(['Rex', 'Name missing at the source'])
  })
  it('counts different names only, without the missing ones', () => {
    expect(distinctNames(['Mei Lin', 'MEI-LIN', 'Rex', 'Name missing at the source'].map((n) => entry(n)))).toBe(2)
  })
  it('puts the tiers in the order of the scale', () => {
    const modes = [{ mode: 'Overall', tiers: ['A', 'Q', 'SS', 'S'], entries: [entry('Rex')] }]
    expect(orderTiers('sp', 'Game8', modes)[0].tiers).toEqual(['SS', 'S', 'A', 'Q'])
  })
  it('only a dash says that a tier is empty', () => {
    expect(() => requireEmptyTier('X', 'S', ' - ')).not.toThrow()
    expect(() => requireEmptyTier('X', 'S', ' ')).toThrow(/blank cell/)
    expect(() => requireEmptyTier('X', 'S', 'soon')).toThrow(/text instead/)
  })
})
