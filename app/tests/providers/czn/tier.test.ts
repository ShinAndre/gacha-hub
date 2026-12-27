import { describe, expect, it, vi } from 'vitest'
import { parseCznCharacters } from '../../../src/main/providers/czn/characters'
import { parseCznGame8Tier } from '../../../src/main/providers/czn/tier-game8'
import { parseCznPocketgamerTier } from '../../../src/main/providers/czn/tier-pocketgamer'
import { providersFor } from '../../../src/main/providers/registry'
import { RefusedError } from '../../../src/main/providers/tier-label'
import { TierListSchema } from '../../../src/shared/schemas'
import { KNOWN_SOURCES } from '../../../src/shared/sources'
import {
  disagreements,
  resolveTier,
  tierOrdinal,
  unratedCharacters
} from '../../../src/shared/tiers'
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
    expect(() => parseCznGame8Tier(g8Page.replace('alt="SS Rank"', 'alt=""'))).toThrow(
      /Game8.*tier label/
    )
    expect(() => parseCznGame8Tier(g8Page.replace('Overall Tier List', 'Tiers'))).toThrow(/Game8/)
    expect(() =>
      parseCznGame8Tier(g8Page.replace(/(alt="C Rank"[\s\S]*?<td>)[\s\S]*?<\/td>/, '$1</td>'))
    ).toThrow(/Game8.*blank cell/)
    expect(() =>
      parseCznGame8Tier(g8Page.replace(/(alt="C Rank"[\s\S]*?)<\/table>/, '$1'))
    ).toThrow(/Game8.*closed/)
    // a later table without its end leaves the list whole
    expect(parseCznGame8Tier(g8Page.replace(/<\/table>\s*<\/body>/, '</body>'))).toEqual(game8)
    const rows = g8Page.split(/(?=<tr)/)
    const lost = rows
      .filter((r) => !/^<tr[^>]*>\s*<th[^>]*>\s*<img alt="(S\+|B) Rank"/.test(r))
      .join('')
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
    expect(() => parseCznPocketgamerTier(pgPage.replace('B Tier', 'Good ones'))).toThrow(
      /PocketGamer.*Good ones/
    )
    const parts = pgPage.split(/(?=<div class="list-entry">)/)
    expect(() =>
      parseCznPocketgamerTier(parts.filter((p) => !p.includes('B Tier')).join(''))
    ).toThrow(/PocketGamer.*"B"/)
    expect(() => parseCznPocketgamerTier('<html></html>')).toThrow(/PocketGamer/)
  })
  it.each(['S+', 'SSS', 'SS'])(
    'a tier "%s" that is not on the scale keeps its place on the page and is logged',
    (tier) => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      const added = (after: string): string => {
        const parts = pgPage.split(/(?=<div class="list-entry">)/)
        const at = parts.findIndex((p) => p.includes(after))
        parts.splice(
          at,
          0,
          `<div class="list-entry"><h3>9 ${tier} Tier</h3><ul><li>Olga</li><li>Rita</li></ul></div>`
        )
        return parts.join('')
      }
      const read = parseCznPocketgamerTier(added('S Tier'))
      expect(read.modes[0].tiers).toEqual([tier, 'S', 'A', 'B', 'C'])
      expect(warn).toHaveBeenCalledWith(expect.stringContaining(`"${tier}"`))
      // the place on the page also says which of two tiers is the better one
      const tiersOf = (page: string, name: string): string[] =>
        resolveTier(parseCznPocketgamerTier(page), chars, 'czn')
          .modes[0].entries.filter((e) => e.sourceName === name)
          .map((e) => e.tier)
      expect(tiersOf(added('S Tier'), 'Olga')).toEqual([tier])
      expect(tiersOf(added('A Tier'), 'Olga')).toEqual(['S'])
      expect(tiersOf(added('A Tier'), 'Tiphera')).toEqual(['S'])
      warn.mockRestore()
    }
  )
  it('a tier with another name does not count as a lost section, a second section of a tier adds no row', () => {
    expect(parseCznPocketgamerTier(pgPage.replace('B Tier', 'D Tier')).modes[0].tiers).toEqual([
      'S',
      'A',
      'D',
      'C'
    ])
    const twice = pgPage.replace(
      '<div class="list-entry">',
      '<div class="list-entry"><h3>S Tier</h3><ul><li>Rita</li></ul></div>$&'
    )
    expect(parseCznPocketgamerTier(twice).modes[0].tiers).toEqual(['S', 'A', 'B', 'C'])
  })
  it('a heading for two tiers, like "B/C", stands for both of them', () => {
    const parts = pgPage.split(/(?=<div class="list-entry">)/)
    const items = /<li>[^]*<\/li>/.exec(parts.find((p) => p.includes('C Tier'))!)![0]
    const merged = parts
      .map((p) =>
        p.includes('B Tier') ? p.replace('B Tier', 'B/C Tier').replace('<li>', `${items}<li>`) : p
      )
      .map((p) =>
        p.includes('C Tier') && !p.includes('B/C') ? p.slice(p.lastIndexOf('</div>') + 6) : p
      )
      .join('')
    const { modes } = parseCznPocketgamerTier(merged)
    expect(modes[0].tiers).toEqual(['S', 'A', 'B/C'])
    expect(modes[0].entries.map((e) => e.sourceName).sort()).toEqual(
      pg.modes[0].entries.map((e) => e.sourceName).sort()
    )
    // it does not stand for a third one
    expect(() => parseCznPocketgamerTier(merged.replace('A Tier', 'S Tier'))).toThrow(
      /PocketGamer.*"A"/
    )
  })
  it('a lost tier is refused, until it is accepted', () => {
    const parts = pgPage.split(/(?=<div class="list-entry">)/)
    const lost = parts.filter((p) => !p.includes('B Tier')).join('')
    expect(() => parseCznPocketgamerTier(lost)).toThrow(RefusedError)
    const acceptNote = vi.fn(() => true)
    expect(parseCznPocketgamerTier(lost, undefined, acceptNote).modes[0].tiers).toEqual([
      'S',
      'A',
      'C'
    ])
    expect(acceptNote).toHaveBeenCalledExactlyOnceWith('no section for tier "b"')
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
    expect(() => parseCznPocketgamerTier(pgPage.slice(0, pgPage.lastIndexOf('</li>')))).toThrow(
      /PocketGamer.*not closed/
    )
  })
  it('throws wherever the page is cut off', () => {
    for (let end = pgPage.indexOf('</h1>'); end < pgPage.lastIndexOf('</html>'); end += 11)
      expect(() => parseCznPocketgamerTier(pgPage.slice(0, end)), `cut at ${end}`).toThrow(
        /PocketGamer/
      )
    expect(() => parseCznPocketgamerTier(pgPage.replace('</html>', ''))).toThrow(
      /PocketGamer.*cut off/
    )
  })
  it('throws below 29 entries', () => {
    let left = 12
    const page = pgPage.replace(/<li>[\s\S]*?<\/li>/g, (li) => (left-- > 0 ? '' : li))
    expect(() => parseCznPocketgamerTier(page)).toThrow(/2\d entries.*at least 29/)
  })
})

describe('both lists', () => {
  it('every name is a combatant and every tier is on the scale', () => {
    const entries = lists.flatMap((l) =>
      l.modes.flatMap((m) => m.entries.map((e) => ({ ...e, source: l.source })))
    )
    expect(entries.filter((e) => !e.characterId).map((e) => e.sourceName)).toEqual([])
    expect(entries.filter((e) => tierOrdinal('czn', e.source, e.tier) === null)).toEqual([])
    expect(unratedCharacters(chars, lists)).toEqual([])
  })
  it('disagree on ten combatants', () => {
    expect([...disagreements(lists)].map(nameOf).sort()).toEqual([
      'Beryl',
      'Cassius',
      'Hugo',
      'Nia',
      'Nine',
      'Olga',
      'Orlea',
      'Renoa',
      'Rita',
      'Selena'
    ])
  })
  it('the providers are registered in the order of the known sources', () => {
    const ids = ['czn.characters', 'czn.tier.game8', 'czn.tier.pocketgamer', 'czn.tier.calculated']
    const lists = <T extends { kind: string }>(of: T[] = []): T[] =>
      of.filter((s) => s.kind === 'tier' || s.kind === 'characters')
    expect(lists(providersFor('czn')).map((p) => p.id)).toEqual(ids)
    expect(lists(KNOWN_SOURCES.czn).map((s) => s.id)).toEqual(ids)
  })
})
