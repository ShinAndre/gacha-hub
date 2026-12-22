import { describe, expect, it } from 'vitest'
import { parseAkCharacters } from '../../../src/main/providers/ak/characters'
import { parseAkPocketgamerTier } from '../../../src/main/providers/ak/tier-pocketgamer'
import { parseAkPocketTacticsTier } from '../../../src/main/providers/ak/tier-pockettactics'
import { providersFor } from '../../../src/main/providers/registry'
import { GAMES } from '../../../src/shared/games'
import { TierListSchema } from '../../../src/shared/schemas'
import { KNOWN_SOURCES } from '../../../src/shared/sources'
import { disagreements, resolveTier, tierOrdinal, unratedCharacters } from '../../../src/shared/tiers'
import type { TierList } from '../../../src/shared/types'
import { tierCounts } from '../tier-counts'
import { CLASSES, fixture, json } from './ak'

const chars = parseAkCharacters(json('characters.json'))
const pgPage = fixture('pocketgamer-tier.html')
const ptPage = fixture('pockettactics-tier.html')
const pg = parseAkPocketgamerTier(pgPage)
const pt = parseAkPocketTacticsTier(ptPage)
const lists = [pg, pt].map((l) => resolveTier(l, chars, 'ak'))
const mode = (l: TierList, name: string): TierList['modes'][number] => l.modes.find((m) => m.mode === name)!
const names = (l: TierList, cls: string): string[] => mode(l, cls).entries.map((e) => e.sourceName)
const total = (l: TierList): number => l.modes.reduce((n, m) => n + m.entries.length, 0)
const nameOf = (id: string | null): string | undefined => chars.find((c) => c.id === id)?.name

describe('PocketGamer', () => {
  it('has one mode per class with the tiers of the page', () => {
    expect(pg.modes.map((m) => m.mode)).toEqual(CLASSES)
    expect(Object.fromEntries(pg.modes.map((m) => [m.mode, tierCounts(m)]))).toEqual({
      Vanguard: { SS: 4, S: 9, A: 13, B: 9, C: 6 },
      Guard: { S: 23, A: 25, B: 13, C: 9 },
      Defender: { S: 12, A: 15, B: 8, C: 4 },
      Sniper: { S: 13, A: 15, B: 10, C: 9 },
      Caster: { S: 17, A: 15, B: 6, C: 6 },
      Medic: { S: 11, A: 7, B: 7, C: 3 },
      Supporter: { S: 13, A: 14, B: 4, C: 4 },
      Specialist: { S: 13, A: 18, B: 6, C: 2 }
    })
    expect(TierListSchema.safeParse(pg).success).toBe(true)
  })
  it('splits two names written without a comma and drops a stray character', () => {
    expect(names(pg, 'Defender')).toEqual(expect.arrayContaining(['Croissant', 'Cuora']))
    expect(names(pg, 'Guard')).toEqual(expect.arrayContaining(['Chongyue', 'Utage']))
    expect(names(pg, 'Guard')).not.toContain('`k')
    // a full stop or a single letter can be part of a name
    expect(names(pg, 'Specialist')).toContain('Mr. Nothing')
    expect(names(pg, 'Sniper')).toContain('W')
  })
  it('has the date and version of the page', () => {
    expect(pg.sourceUpdated).toMatch(/^2026-12-04T/)
    expect(pg.version).toBe('37.7.41')
  })
})

describe('Pocket Tactics', () => {
  it('has the same modes in the same order', () => {
    expect(pt.modes.map((m) => m.mode)).toEqual(CLASSES)
    expect(total(pt)).toBe(417)
    expect(tierCounts(mode(pt, 'Sniper'))).toEqual({ SS: 1, S: 3, A: 11, B: 16, C: 23, D: 3, F: 1 })
    expect(TierListSchema.safeParse(pt).success).toBe(true)
  })
  it('has the date of the page and no version', () => {
    expect(pt.sourceUpdated).toBe('2026-11-22T16:51:53.000Z')
    expect(pt.version).toBeUndefined()
  })
})

describe.each([
  { source: 'PocketGamer', page: pgPage, parse: parseAkPocketgamerTier, medics: 'Medics tier list', smallest: 28 },
  { source: 'Pocket Tactics', page: ptPage, parse: parseAkPocketTacticsTier, medics: 'Arknights medic tier list', smallest: 39 }
])('$source, damaged page', ({ source, page, parse, medics, smallest }) => {
  /** The page with the table that follows the heading of the medics changed. */
  const damageMedics = (change: (table: string) => string): string => {
    const start = page.indexOf('<table', page.indexOf(medics))
    const end = page.indexOf('</table>', start)
    return page.slice(0, start) + change(page.slice(start, end)) + page.slice(end)
  }
  const cell = /<td>B<\/td>/

  it('is read as long as nothing is damaged', () => expect(parse(damageMedics((t) => t))).toEqual(parse(page)))
  it.each([
    ['empty', '<td></td>'],
    ['unknown', '<td>Best</td>'],
    ['missing', '']
  ])('fails when the tier of a row is %s', (_, label) => {
    const damaged = damageMedics((t) => t.replace(cell, label))
    expect(damaged).not.toBe(page)
    expect(() => parse(damaged)).toThrow(new RegExp(`${source}, Medic: .*not a known tier`))
  })
  it('fails when a row has operators in a further cell', () => {
    expect(() => parse(damageMedics((t) => t.replace('</tr>', '</tr><tr><td>S</td><td>Lumen</td><td>Ansel</td></tr>')))).toThrow(
      /Medic: .*not a known tier/
    )
  })
  it.each([
    ['empty', ''],
    ['unknown', 'Healers']
  ])('fails when the heading of a class is %s', (_, heading) => {
    expect(() => parse(page.replace(medics, heading))).toThrow(new RegExp(`${source}: tier table without a class`))
  })
  it('fails when a class is missing', () => {
    expect(() => parse(damageMedics(() => '<table>'))).toThrow(new RegExp(`${source}, Medic: 0 entries`))
  })
  it('fails when a class lost more than a quarter of its operators, whatever the others have', () => {
    const keep = Math.floor(smallest * 0.75)
    const medicsOnly = (n: number): string => {
      const names = Array.from({ length: n }, (_, i) => `Medic ${i}`).join(', ')
      return damageMedics(() => `<table><tr><td>Tier</td><td>Operator</td></tr><tr><td>S</td><td>${names}</td></tr>`)
    }
    expect(() => parse(medicsOnly(keep - 1))).toThrow(new RegExp(`${source}, Medic: ${keep - 1} entries`))
    expect(mode(parse(medicsOnly(keep)), 'Medic').entries).toHaveLength(keep)
  })
  it('leaves a table about something else alone', () => {
    const extra = '<h2>Best teams</h2><table><tr><td>Tier</td><td>Team</td></tr><tr><td>S</td><td>Any</td></tr></table>'
    expect(parse(page.replace('</body>', `${extra}</body>`))).toEqual(parse(page))
  })
  it('fails on an empty page', () => expect(() => parse('<html></html>')).toThrow(new RegExp(source)))
})

describe('both lists', () => {
  it('every name is an operator and every tier is on the scale', () => {
    const entries = lists.flatMap((l) => l.modes.flatMap((m) => m.entries.map((e) => ({ ...e, source: l.source }))))
    expect(entries.filter((e) => !e.characterId).map((e) => e.sourceName)).toEqual([])
    expect(entries.filter((e) => tierOrdinal('ak', e.source, e.tier) === null)).toEqual([])
  })
  it('tell the operators apart from their alternate forms', () => {
    const found = (cls: string, sourceName: string): string | undefined =>
      nameOf(mode(lists[0], cls).entries.find((e) => e.sourceName === sourceName)?.characterId ?? null)
    expect(found('Guard', 'Lappland')).toBe('Lappland')
    expect(found('Guard', 'Lappland (Alt)')).toBe('Lappland the Decadenza')
    expect(found('Defender', 'Hoshiguma (Alt)')).toBe('Hoshiguma the Breacher')
    expect(found('Vanguard', 'SilverAsh Alter')).toBe('SilverAsh the Reignfrost')
  })
  it('the forms of Amiya are Amiya, each in its class', () => {
    const rated = lists.map((l) =>
      l.modes.filter((m) => m.entries.some((e) => e.characterId === 'char_002_amiya')).map((m) => m.mode)
    )
    expect(rated).toEqual([
      ['Guard', 'Caster'],
      ['Guard', 'Caster', 'Medic']
    ])
  })
  it('disagree on 5 operators when the same class is compared', () => {
    const inClass = (cls: string): TierList[] => lists.map((l) => ({ ...l, modes: [mode(l, cls)] }))
    expect(CLASSES.flatMap((cls) => [...disagreements(inClass(cls))].map(nameOf)).sort()).toEqual([
      'Fang the Fire-Sharpened',
      'Greyy the Lightningbearer',
      'Mon3tr',
      'Violet Mizutsune Orchid',
      'Wind Chimes'
    ])
  })
  it('the operators no list rates stay in the roster as not rated', () => {
    expect(unratedCharacters(chars, lists).map((c) => c.name)).toEqual(['GALLUS²', 'Pedro', 'Aphrissa'])
  })
  it('the providers are registered in the order of the known sources', () => {
    const ids = ['ak.characters', 'ak.tier.pocketgamer', 'ak.tier.pockettactics']
    expect(providersFor('ak').map((p) => p.id)).toEqual(ids)
    expect(KNOWN_SOURCES.ak?.map((s) => s.id)).toEqual(ids)
    expect(KNOWN_SOURCES.ak?.map((s) => s.label)).toEqual(providersFor('ak').map((p) => p.label))
    expect(GAMES.find((g) => g.id === 'ak')?.implemented).toBe(true)
  })
})
