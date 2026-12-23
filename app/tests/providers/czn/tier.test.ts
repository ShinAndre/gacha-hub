import { describe, expect, it } from 'vitest'
import { parseCznCharacters } from '../../../src/main/providers/czn/characters'
import { parseCznGame8Tier } from '../../../src/main/providers/czn/tier-game8'
import { parseCznPocketgamerTier } from '../../../src/main/providers/czn/tier-pocketgamer'
import { providersFor } from '../../../src/main/providers/registry'
import { TierListSchema } from '../../../src/shared/schemas'
import { KNOWN_SOURCES } from '../../../src/shared/sources'
import { disagreements, resolveTier, tierOrdinal, unratedCharacters } from '../../../src/shared/tiers'
import { tierCounts } from '../tier-counts'
import { fixture } from './czn'

const chars = parseCznCharacters([fixture('characters.html')])
const g8Page = fixture('game8-tier.html')
const pgPage = fixture('pocketgamer-tier.html')
const game8 = parseCznGame8Tier(g8Page)
const pg = parseCznPocketgamerTier(pgPage)
const lists = [game8, pg].map((l) => resolveTier(l, chars, 'czn'))
const nameOf = (id: string): string | undefined => chars.find((c) => c.id === id)?.name

describe('Game8', () => {
  it('reads the overall table', () => {
    expect(game8.modes.map((m) => m.mode)).toEqual(['Overall'])
    expect(tierCounts(game8.modes[0])).toEqual({ SS: 5, 'S+': 10, S: 9, A: 8, B: 5, C: 4 })
    expect(TierListSchema.safeParse(game8).success).toBe(true)
  })
  it('has the date of the page', () => expect(game8.sourceUpdated).toMatch(/^2026-12-02T/))
  it('throws when a label, the table or a quarter of the characters is lost', () => {
    expect(() => parseCznGame8Tier(g8Page.replace('alt="SS Rank"', 'alt=""'))).toThrow(/Game8.*tier label/)
    expect(() => parseCznGame8Tier(g8Page.replace('Overall Tier List', 'Tiers'))).toThrow(/Game8/)
    expect(() => parseCznGame8Tier(g8Page.replace(/(alt="C Rank"[\s\S]*?<td>)[\s\S]*?<\/td>/, '$1</td>'))).toThrow(/Game8.*blank cell/)
    expect(() => parseCznGame8Tier(g8Page.replace(/(alt="C Rank"[\s\S]*?)<\/table>/, '$1'))).toThrow(/Game8.*closed/)
    // a later table without its end leaves the list whole
    expect(parseCznGame8Tier(g8Page.replace(/<\/table>\s*<\/body>/, '</body>'))).toEqual(game8)
    const rows = g8Page.split(/(?=<tr)/)
    const lost = rows.filter((r) => !/^<tr[^>]*>\s*<th[^>]*>\s*<img alt="(S\+|B) Rank"/.test(r)).join('')
    expect(() => parseCznGame8Tier(lost)).toThrow(/26 entries/)
  })
})

describe('PocketGamer', () => {
  it('reads one tier per section', () => {
    expect(pg.modes.map((m) => m.mode)).toEqual(['Overall'])
    expect(tierCounts(pg.modes[0])).toEqual({ S: 15, A: 14, B: 6, C: 4 })
    expect(TierListSchema.safeParse(pg).success).toBe(true)
  })
  it('has the date and version of the page', () => {
    expect(pg.sourceUpdated).toBe('2026-12-15T00:00:00.000Z')
    expect(pg.version).toBe('1.0.853')
  })
  it('Tiphera, listed in S and in A, keeps S', () => {
    const tiphera = (l: typeof pg): string[] =>
      l.modes[0].entries.filter((e) => e.sourceName === 'Tiphera').map((e) => e.tier)
    expect(tiphera(pg)).toEqual(['S', 'A'])
    expect(tiphera(lists[1])).toEqual(['S'])
  })
  it('throws when a heading is no known tier or a tier is missing', () => {
    expect(() => parseCznPocketgamerTier(pgPage.replace('B Tier', 'Good ones'))).toThrow(/PocketGamer.*Good ones/)
    expect(() => parseCznPocketgamerTier(pgPage.replace('B Tier', 'D Tier'))).toThrow(/PocketGamer.*D Tier/)
    const parts = pgPage.split(/(?=<div class="list-entry">)/)
    expect(() => parseCznPocketgamerTier(parts.filter((p) => !p.includes('B Tier')).join(''))).toThrow(/PocketGamer.*"B"/)
    expect(() => parseCznPocketgamerTier('<html></html>')).toThrow(/PocketGamer/)
  })
  it('throws when a name is blank or a tier has no list, a dash is an empty tier', () => {
    const blank = pgPage.replace(/(<li>[^<]*(?:<\w+>)*\s*)Olga/, '$1')
    expect(blank).not.toBe(pgPage)
    expect(() => parseCznPocketgamerTier(blank)).toThrow(/PocketGamer.*"S".*blank cell/)
    const parts = pgPage.split(/(?=<div class="list-entry">)/)
    const cTier = (items: string): string =>
      parts.map((p) => (p.includes('C Tier') ? p.replace(/<li>[\s\S]*<\/li>/, items) : p)).join('')
    expect(() => parseCznPocketgamerTier(cTier(''))).toThrow(/PocketGamer.*"C".*blank cell/)
    expect(parseCznPocketgamerTier(cTier('<li>-</li>')).modes[0].entries).toHaveLength(35)
  })
  it('throws when the page breaks off inside a section', () => {
    expect(() => parseCznPocketgamerTier(pgPage.slice(0, pgPage.lastIndexOf('</li>')))).toThrow(/PocketGamer.*not closed/)
  })
  it('throws below 29 entries', () => {
    let left = 12
    const page = pgPage.replace(/<li>[\s\S]*?<\/li>/g, (li) => (left-- > 0 ? '' : li))
    expect(() => parseCznPocketgamerTier(page)).toThrow(/2\d entries.*at least 29/)
  })
})

describe('both lists', () => {
  it('every name is a combatant and every tier is on the scale', () => {
    const entries = lists.flatMap((l) => l.modes.flatMap((m) => m.entries.map((e) => ({ ...e, source: l.source }))))
    expect(entries.filter((e) => !e.characterId).map((e) => e.sourceName)).toEqual([])
    expect(entries.filter((e) => tierOrdinal('czn', e.source, e.tier) === null)).toEqual([])
    expect(unratedCharacters(chars, lists)).toEqual([])
  })
  it('disagree on ten combatants', () => {
    expect([...disagreements(lists)].map(nameOf).sort()).toEqual(
      ['Beryl', 'Cassius', 'Hugo', 'Nia', 'Nine', 'Olga', 'Orlea', 'Renoa', 'Rita', 'Selena'])
  })
  it('the providers are registered in the order of the known sources', () => {
    const ids = ['czn.characters', 'czn.tier.game8', 'czn.tier.pocketgamer']
    expect(providersFor('czn').map((p) => p.id)).toEqual(ids)
    expect(KNOWN_SOURCES.czn?.map((s) => s.id)).toEqual(ids)
    expect(KNOWN_SOURCES.czn?.map((s) => s.label)).toEqual(providersFor('czn').map((p) => p.label))
  })
})
