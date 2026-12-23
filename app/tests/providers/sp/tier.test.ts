import { describe, expect, it } from 'vitest'
import { providersFor } from '../../../src/main/providers/registry'
import { parseSpCharacters } from '../../../src/main/providers/sp/characters'
import { parseSpGame8Tier } from '../../../src/main/providers/sp/tier-game8'
import { parseSpPocketgamerTier } from '../../../src/main/providers/sp/tier-pocketgamer'
import { TierListSchema } from '../../../src/shared/schemas'
import { KNOWN_SOURCES } from '../../../src/shared/sources'
import {
  disagreements,
  resolveTier,
  tierOrdinal,
  unratedCharacters
} from '../../../src/shared/tiers'
import { tierCounts } from '../tier-counts'
import { fixture } from './sp'

const chars = parseSpCharacters([fixture('characters.html')])
const g8Page = fixture('game8-tier.html')
const pgPage = fixture('pocketgamer-tier.html')
const game8 = parseSpGame8Tier(g8Page)
const pg = parseSpPocketgamerTier(pgPage)
const lists = [game8, pg].map((l) => resolveTier(l, chars, 'sp'))
const nameOf = (id: string): string | undefined => chars.find((c) => c.id === id)?.name

describe('Game8', () => {
  it('has the three modes with the tiers of the page', () => {
    expect(game8.modes.map((m) => m.mode)).toEqual(['Overall', 'DPS', 'Supports'])
    expect(game8.modes.map(tierCounts)).toEqual([
      { SS: 2, S: 4, A: 6, B: 6, C: 1 },
      { SS: 1, S: 2, A: 2, B: 4 },
      { SS: 2, S: 4, A: 3, B: 1 }
    ])
    expect(TierListSchema.safeParse(game8).success).toBe(true)
  })
  it('has the date of the page, which states no version', () => {
    expect(game8.sourceUpdated).toMatch(/^2026-12-22T/)
    expect(game8.version).toBeUndefined()
  })
  it('throws when a mode, a label or a quarter of the characters is lost', () => {
    expect(() => parseSpGame8Tier(g8Page.replace('>Best Supports<', '>Best Helpers<'))).toThrow(
      /Game8.*Supports/
    )
    expect(() => parseSpGame8Tier(g8Page.replace('>SS Tier<', '>Top<'))).toThrow(
      /Game8.*tier label/
    )
    expect(() =>
      parseSpGame8Tier(g8Page.replace(/(>C Tier<\/th>\s*<td>)[\s\S]*?<\/td>/, '$1</td>'))
    ).toThrow(/Game8.*blank cell/)
    const rows = g8Page.split(/(?=<tr)/)
    const lost = rows.findIndex((r) => r.includes('>A Tier<'))
    expect(() => parseSpGame8Tier(rows.filter((_, i) => i !== lost).join(''))).toThrow(
      /Overall.*13 entries/
    )
  })
})

describe('PocketGamer', () => {
  it('has one list with the tiers of the page', () => {
    expect(pg.modes.map((m) => m.mode)).toEqual(['Overall'])
    expect(tierCounts(pg.modes[0])).toEqual({ 'S+': 2, S: 3, A: 7, B: 5, C: 2 })
    expect(TierListSchema.safeParse(pg).success).toBe(true)
  })
  it('has the date it was published, the only one it states', () => {
    expect(pg.sourceUpdated).toBe('2026-12-16T01:26:00.000Z')
    expect(pg.version).toBeUndefined()
  })
  it('throws when a label, the table or a quarter of the characters is lost', () => {
    expect(() => parseSpPocketgamerTier(pgPage.replace('Captain Kaboom, Skink', ''))).toThrow(
      /PocketGamer.*"C".*blank cell/
    )
    expect(() => parseSpPocketgamerTier(pgPage.replace('</table>', ''))).toThrow(
      /PocketGamer.*closed/
    )
    const blank = pgPage.replace(/(<td>[^A-Za-z]*(?:<\w+>)*)S\+/, '$1Best')
    expect(blank).not.toBe(pgPage)
    expect(() => parseSpPocketgamerTier(blank)).toThrow(/PocketGamer.*tier label/)
    expect(() =>
      parseSpPocketgamerTier(pgPage.replace('Detective, Morgane, Feys, Cordelia, Grimm,', ''))
    ).toThrow(/14 entries/)
    expect(() => parseSpPocketgamerTier('<table><tr><td>Codes</td></tr></table>')).toThrow(
      /PocketGamer/
    )
  })
})

describe('both lists', () => {
  it('every name is a character and every tier is on the scale', () => {
    const entries = lists.flatMap((l) =>
      l.modes.flatMap((m) => m.entries.map((e) => ({ ...e, source: l.source })))
    )
    expect(entries.filter((e) => !e.characterId).map((e) => e.sourceName)).toEqual([])
    expect(entries.filter((e) => tierOrdinal('sp', e.source, e.tier) === null)).toEqual([])
  })
  it('disagree on Captain Kaboom only; Red Rose is not rated', () => {
    expect([...disagreements(lists)].map(nameOf)).toEqual(['Captain Kaboom'])
    expect(unratedCharacters(chars, lists).map((c) => c.name)).toEqual(['Red Rose'])
  })
  it('the providers are registered in the order of the known sources', () => {
    const ids = ['sp.characters', 'sp.tier.game8', 'sp.tier.pocketgamer']
    const lists = <T extends { kind: string }>(of: T[] = []): T[] =>
      of.filter((s) => s.kind === 'tier' || s.kind === 'characters')
    expect(lists(providersFor('sp')).map((p) => p.id)).toEqual(ids)
    expect(lists(KNOWN_SOURCES.sp).map((s) => s.id)).toEqual(ids)
  })
})
