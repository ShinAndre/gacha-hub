import { describe, expect, it, vi } from 'vitest'
import { parseAkCharacters } from '../../../src/main/providers/ak/parse-characters'
import { parseAkPocketgamerTier } from '../../../src/main/providers/ak/tier-pocketgamer'
import { parseAkPocketTacticsTier } from '../../../src/main/providers/ak/tier-pockettactics'
import { knownNames } from '../../../src/main/providers/known-names'
import { MISSING_NAME } from '../../../src/main/providers/tier-label'
import { providersFor } from '../../../src/main/providers/registry'
import { GAME_DATA } from '../../../src/shared/game-data'
import { matchCharacter } from '../../../src/shared/names'
import { GAMES } from '../../../src/shared/games'
import { TierListSchema } from '../../../src/shared/schemas'
import { KNOWN_SOURCES } from '../../../src/shared/sources'
import {
  disagreements,
  resolveTier,
  tierOrdinal,
  unratedCharacters
} from '../../../src/shared/tiers'
import type { TierList } from '../../../src/shared/types'
import { tierCounts } from '../tier-counts'
import { CLASSES, fixture, json } from './ak'

const chars = parseAkCharacters(json('characters.json'))
const pgPage = fixture('pocketgamer-tier.html')
const ptPage = fixture('pockettactics-tier.html')
const pg = parseAkPocketgamerTier(pgPage)
const pt = parseAkPocketTacticsTier(ptPage)
const lists = [pg, pt].map((l) => resolveTier(l, chars, 'ak'))
const mode = (l: TierList, name: string): TierList['modes'][number] =>
  l.modes.find((m) => m.mode === name)!
const names = (l: TierList, cls: string): string[] => mode(l, cls).entries.map((e) => e.sourceName)
const total = (l: TierList): number => l.modes.reduce((n, m) => n + m.entries.length, 0)
const nameOf = (id: string | null): string | undefined => chars.find((c) => c.id === id)?.name

describe('PocketGamer', () => {
  it('has one mode per class with the tiers of the page', () => {
    expect(pg.modes.map((m) => m.mode)).toEqual(CLASSES)
    expect(Object.fromEntries(pg.modes.map((m) => [m.mode, tierCounts(m)]))).toEqual({
      Vanguard: { SS: 4, S: 9, A: 13, B: 9, C: 6 },
      Guard: { S: 23, A: 25, B: 13, C: 9 },
      Defender: { S: 12, A: 15, B: 8, C: 4 }, // "Croissant. Cuora" is two
      Sniper: { S: 13, A: 15, B: 10, C: 9 },
      Caster: { S: 17, A: 15, B: 6, C: 6 },
      Medic: { S: 11, A: 7, B: 7, C: 3 },
      Supporter: { S: 13, A: 14, B: 4, C: 4 },
      Specialist: { S: 13, A: 18, B: 6, C: 2 }
    })
    expect(TierListSchema.safeParse(pg).success).toBe(true)
  })
  it('splits two names with a full stop between them, not after a title', () => {
    expect(names(pg, 'Defender')).toEqual(expect.arrayContaining(['Croissant', 'Cuora']))
    expect(names(pg, 'Specialist')).toContain('Mr. Nothing')
    expect(names(pg, 'Caster')).toContain('Miss.Christine')
  })
  it('keeps a slip that is no name as a missing name, and an operator with a name of one letter', () => {
    const guards = mode(pg, 'Guard').entries
    expect(guards.filter((e) => e.sourceName === MISSING_NAME).map((e) => e.tier)).toEqual(['A'])
    expect(names(pg, 'Guard').some((n) => n.includes('`'))).toBe(false)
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
  {
    source: 'PocketGamer',
    page: pgPage,
    parse: parseAkPocketgamerTier,
    medics: 'Medics tier list',
    smallest: 28
  },
  {
    source: 'Pocket Tactics',
    page: ptPage,
    parse: parseAkPocketTacticsTier,
    medics: 'Arknights medic tier list',
    smallest: 39
  }
])('$source, damaged page', ({ source, page, parse, medics, smallest }) => {
  /** The page with the table that follows the heading of the medics changed. */
  const damageMedics = (change: (table: string) => string): string => {
    const start = page.indexOf('<table', page.indexOf(medics))
    const end = page.indexOf('</table>', start)
    return page.slice(0, start) + change(page.slice(start, end)) + page.slice(end)
  }
  const cell = /<td>B<\/td>/
  /** The page with only the medics of one row. */
  const medicRow = (cellHtml: string): string =>
    damageMedics((t) => t.replace(/<\/tr>/, `</tr><tr><td>S</td><td>${cellHtml}</td></tr>`))
  const added = (html: string): string[] => {
    const before = names(parse(page), 'Medic')
    return names(parse(html), 'Medic').filter((n) => !before.includes(n))
  }

  const count = (n: number): string[] => Array.from({ length: n }, (_, i) => `Medic ${i}`)
  const medicsOnly = (ops: string[]): string =>
    damageMedics(
      () =>
        `<table><tr><td>Tier</td><td>Operator</td></tr><tr><td>S</td><td>${ops.join(', ')}</td></tr>`
    )

  it('is read as long as nothing is damaged', () =>
    expect(parse(damageMedics((t) => t))).toEqual(parse(page)))
  it.each([
    ['empty', '<td></td>'],
    ['unknown', '<td>Best</td>'],
    ['missing', '']
  ])('fails when the tier of a row is %s', (_, label) => {
    const damaged = damageMedics((t) => t.replace(cell, label))
    expect(damaged).not.toBe(page)
    expect(() => parse(damaged)).toThrow(new RegExp(`${source}, Medic: unreadable tier`))
  })
  it('fails when a row has operators in a further cell that no tier has', () => {
    const known = knownNames(chars, GAME_DATA.ak.aliases)
    const further = (name: string): string =>
      damageMedics((t) =>
        t.replace('</tr>', `</tr><tr><td>S</td><td>Lumen</td><td>${name}</td></tr>`)
      )
    expect(() => parse(further('Aphrissa'), known)).toThrow(/Medic: unreadable tier/)
    expect(() => parse(further('Ansel'), known)).not.toThrow()
    expect(() => parse(further('Ansel, Gavial'))).toThrow(/Medic: unreadable tier/)
  })
  it.each([
    ['empty', ''],
    ['unknown', 'Healers']
  ])('fails when the heading of a class is %s', (_, heading) => {
    expect(() => parse(page.replace(medics, heading))).toThrow(
      new RegExp(`${source}: tier table without a class`)
    )
  })
  it('fails when a class is missing', () => {
    expect(() => parse(damageMedics(() => '<table>'))).toThrow(
      new RegExp(`${source}, Medic: 0 entries`)
    )
  })
  it('fails when a row has a tier but no operators, unless a dash says so', () => {
    expect(() => parse(medicRow(' '))).toThrow(
      new RegExp(`${source}, Medic: tier "S" has a blank cell`)
    )
    expect(parse(medicRow('-'))).toEqual(parse(page))
  })
  it('skips a legend and any other table under the heading of a class', () => {
    const legend =
      '<table><tr><th>Tier</th><th>Meaning</th></tr><tr><td>S</td><td>The best, always</td></tr></table>'
    expect(parse(damageMedics((t) => `${legend}${t}`))).toEqual(parse(page))
  })
  it('gives the tiers of a class from best to worst, whatever the order of the rows', () => {
    const turned = damageMedics((t) => {
      const [head, ...rows] = t.match(/<tr[^]*?<\/tr>/g)!
      return `<table>${head}${rows.reverse().join('')}`
    })
    expect(mode(parse(turned), 'Medic').tiers).toEqual(mode(parse(page), 'Medic').tiers)
    expect(mode(parse(turned), 'Medic').entries).toHaveLength(smallest)
  })
  it.each(['S+', 'SSS'])(
    'keeps a tier "%s" that is not on the scale at its place on the page and logs it',
    (tier) => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      const row = `<tr><td>${tier}</td><td>Lumen</td></tr>`
      const { tiers } = mode(parse(page), 'Medic')
      const first = parse(damageMedics((t) => t.replace('</tr>', `</tr>${row}`)))
      expect(mode(first, 'Medic').tiers).toEqual([tier, ...tiers])
      expect(warn).toHaveBeenCalledWith(expect.stringContaining(`"${tier}"`))
      const tierOfLumen = (l: TierList): string[] =>
        mode(resolveTier(l, chars, 'ak'), 'Medic')
          .entries.filter((e) => e.sourceName === 'Lumen')
          .map((e) => e.tier)
      expect(tierOfLumen(first)).toEqual([tier])
      const last = parse(damageMedics((t) => `${t}${row}`))
      expect(mode(last, 'Medic').tiers).toEqual([...tiers, tier])
      expect(tierOfLumen(last)).toEqual(tierOfLumen(parse(page)))
      warn.mockRestore()
    }
  )
  it('gives the classes in the same order, whatever the order of the page', () => {
    const start = page.lastIndexOf('<h2', page.indexOf(medics))
    const end = page.indexOf('</table>', start) + '</table>'.length
    const section = page.slice(start, end)
    expect(parse(page.replace(section, '').replace('</h1>', `</h1>${section}`)).modes).toEqual(
      parse(page).modes
    )
  })
  it('fails when a class lost more than a quarter of its operators, whatever the others have', () => {
    const keep = Math.floor(smallest * 0.75)
    expect(() => parse(medicsOnly(count(keep - 1)))).toThrow(
      new RegExp(`${source}, Medic: ${keep - 1} entries`)
    )
    expect(mode(parse(medicsOnly(count(keep))), 'Medic').entries).toHaveLength(keep)
  })
  it('counts an operator listed again, or without a name, only once and not at all', () => {
    const few = count(Math.floor(smallest * 0.75) - 1)
    expect(() => parse(medicsOnly([...few, 'medic 0', 'MEDIC 1', '`k']))).toThrow(
      /Medic: \d+ entries/
    )
  })
  it('fails when every class is just above its minimum but the whole list is not', () => {
    const list = parse(page)
    const tables = list.modes.map((m) => {
      const known = [
        ...new Set(m.entries.map((e) => e.sourceName).filter((n) => n !== MISSING_NAME))
      ]
      const keep = known.slice(0, Math.floor(known.length * 0.75))
      return `<h2>${m.mode} tier list</h2><table><tr><td>Tier</td><td>Operator</td></tr><tr><td>S</td><td>${keep.join(', ')}</td></tr></table>`
    })
    expect(() => parse(tables.join(''))).toThrow(new RegExp(`${source}: \\d+ entries`))
  })
  it('fails when the page breaks off inside a table', () => {
    const last = page.lastIndexOf('</table>')
    expect(() => parse(page.slice(0, last))).toThrow(new RegExp(`${source}: .*cut off`))
  })
  it('separates names at line breaks, blocks, semicolons and full stops', () => {
    expect(added(medicRow('Aa One<br>Bb Two<br/>Cc'))).toEqual(['Aa One', 'Bb Two', 'Cc'])
    expect(added(medicRow('<p>Aa One</p><p>Bb</p><ul><li>Cc</li><li>Dd</li></ul>'))).toEqual([
      'Aa One',
      'Bb',
      'Cc',
      'Dd'
    ])
    expect(added(medicRow('Aa One; Bb. Cc, Mr. Dd, Dr. Ee, Mrs. Ff, Ms. Gg, Miss. Hh'))).toEqual([
      'Aa One',
      'Bb',
      'Cc',
      'Mr. Dd',
      'Dr. Ee',
      'Mrs. Ff',
      'Ms. Gg',
      'Miss. Hh'
    ])
    expect(added(medicRow('<strong>Aa</strong> <a href="#">One</a>'))).toEqual(['Aa One'])
  })
  it.each(['h4', 'section', 'article', 'blockquote', 'dt', 'dd', 'figure', 'pre'])(
    'separates names in <%s>',
    (tag) => {
      expect(added(medicRow(`<${tag}>Aa</${tag}><${tag}>Bb</${tag}>`))).toEqual(['Aa', 'Bb'])
    }
  )
  it('separates names at a line across the cell', () => {
    expect(added(medicRow('Aa<hr>Bb'))).toEqual(['Aa', 'Bb'])
  })
  it('knows titles in any case', () => {
    expect(added(medicRow('mr. Aa, MISS. Bb, DR. Cc'))).toEqual(['mr. Aa', 'MISS. Bb', 'DR. Cc'])
  })
  it('keeps names in other scripts, each counted', () => {
    expect(added(medicRow('Лето, 能天使, É'))).toEqual(['Лето', '能天使', 'É'])
    const few = count(Math.floor(smallest * 0.75) - 2)
    expect(() => parse(medicsOnly([...few, 'Лето', '能天使']))).not.toThrow()
  })
  it('takes characters without width for nothing', () => {
    expect(() => parse(medicRow('&#8203;&#65279;'))).toThrow(/Medic: tier "S" has a blank cell/)
    expect(added(medicRow('A\u200ba, \u200d, Bb\ufeff'))).toEqual(['Aa', 'Bb'])
    expect(parse(damageMedics((t) => t.replace(cell, '<td>\u200bB</td>')))).toEqual(parse(page))
  })
  it('fails when several names are missing', () => {
    expect(() => parse(medicRow('`k, `a, ?'))).toThrow(
      new RegExp(`${source}: \\d characters without a name`)
    )
  })
  it('leaves a table about something else alone', () => {
    const extra =
      '<h2>Best teams</h2><table><tr><td>Tier</td><td>Team</td></tr><tr><td>S</td><td>Any</td></tr></table>'
    expect(parse(page.replace('</body>', `${extra}</body>`))).toEqual(parse(page))
  })
  it('fails on an empty page', () =>
    expect(() => parse('<html></html>')).toThrow(new RegExp(source)))
})

describe('both lists', () => {
  it('every name but the missing one is an operator and every tier is on the scale', () => {
    const entries = lists.flatMap((l) =>
      l.modes.flatMap((m) => m.entries.map((e) => ({ ...e, source: l.source })))
    )
    expect(entries.filter((e) => !e.characterId).map((e) => `${e.source} ${e.sourceName}`)).toEqual(
      [`PocketGamer ${MISSING_NAME}`]
    )
    expect(entries.filter((e) => tierOrdinal('ak', e.source, e.tier) === null)).toEqual([])
  })
  it('tell the operators apart from their alternate forms', () => {
    const found = (cls: string, sourceName: string): string | undefined =>
      nameOf(
        mode(lists[0], cls).entries.find((e) => e.sourceName === sourceName)?.characterId ?? null
      )
    expect(found('Guard', 'Lappland')).toBe('Lappland')
    expect(found('Guard', 'Lappland (Alt)')).toBe('Lappland the Decadenza')
    expect(found('Defender', 'Hoshiguma (Alt)')).toBe('Hoshiguma the Breacher')
    expect(found('Vanguard', 'SilverAsh Alter')).toBe('SilverAsh the Reignfrost')
  })
  it.each(['Guard', 'Medic', 'Caster'])('Amiya (%s) is Amiya', (form) => {
    expect(matchCharacter(`Amiya (${form})`, chars, GAME_DATA.ak.aliases)?.name).toBe('Amiya')
  })
  it('the forms of Amiya are Amiya, each in its class', () => {
    const rated = lists.map((l) =>
      l.modes
        .filter((m) => m.entries.some((e) => e.characterId === 'char_002_amiya'))
        .map((m) => m.mode)
    )
    expect(rated).toEqual([
      ['Guard', 'Caster'],
      ['Guard', 'Caster', 'Medic']
    ])
  })
  it('disagree on 5 operators', () => {
    expect([...disagreements(lists)].map(nameOf).sort()).toEqual([
      'Fang the Fire-Sharpened',
      'Greyy the Lightningbearer',
      'Mon3tr',
      'Violet Mizutsune Orchid',
      'Wind Chimes'
    ])
  })
  it('two names without anything between them are found', () => {
    const guards = mode(lists[0], 'Guard').entries.filter((e) =>
      ['Chongyue', 'Utage'].includes(e.sourceName)
    )
    expect(guards.map((e) => [nameOf(e.characterId), e.tier])).toEqual([
      ['Chongyue', 'A'],
      ['Utage', 'A']
    ])
  })
  it('Lappland the Decadenza keeps both classes PocketGamer lists her in', () => {
    const id = chars.find((c) => c.name === 'Lappland the Decadenza')!.id
    const rated = lists[0].modes.flatMap((m) =>
      m.entries.filter((e) => e.characterId === id).map((e) => [m.mode, e.tier])
    )
    expect(rated).toEqual([
      ['Guard', 'S'],
      ['Caster', 'S']
    ])
  })
  it('only these operators are listed under another class than their own', () => {
    const elsewhere = (l: TierList): string[] =>
      l.modes.flatMap((m) =>
        m.entries
          .filter(
            (e) => e.characterId && chars.find((c) => c.id === e.characterId)?.path !== m.mode
          )
          .map((e) => `${e.sourceName}, ${m.mode}`)
      )
    expect(elsewhere(lists[0])).toEqual([
      'Degenbrecher, Vanguard',
      'Jessica the Liberated, Vanguard',
      'Lutomada, Vanguard',
      'Odda, Vanguard',
      'Leto, Vanguard',
      'Lappland (Alt), Guard',
      'Amiya (Guard), Guard',
      'Kazemaru, Defender',
      'Tecno, Sniper',
      'Kirin R Yato, Sniper',
      'Coldshot, Supporter',
      'Raidian, Specialist'
    ])
    expect(elsewhere(lists[1])).toEqual(['Amiya (Guard), Guard', 'Amiya (Medic), Medic'])
  })
  it('the operators no list rates stay in the roster as not rated', () => {
    expect(unratedCharacters(chars, lists).map((c) => c.name)).toEqual([
      'Aphrissa',
      'Pedro',
      'GALLUS²'
    ])
  })
  it('the providers are registered in the order of the known sources', () => {
    const ids = [
      'ak.characters',
      'ak.tier.pocketgamer',
      'ak.tier.pockettactics',
      'ak.tier.calculated'
    ]
    const lists = <T extends { kind: string }>(of: T[] = []): T[] =>
      of.filter((s) => s.kind === 'tier' || s.kind === 'characters')
    expect(lists(providersFor('ak')).map((p) => p.id)).toEqual(ids)
    expect(lists(KNOWN_SOURCES.ak).map((s) => s.id)).toEqual(ids)
    expect(GAMES.find((g) => g.id === 'ak')?.implemented).toBe(true)
  })
})
