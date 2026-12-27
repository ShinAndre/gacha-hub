import { describe, expect, it, vi } from 'vitest'
import { parseEfCharacters } from '../../../src/main/providers/ef/characters'
import { parseEfGame8Tier } from '../../../src/main/providers/ef/tier-game8'
import {
  nameFromFile,
  parseEfPocketgamerTier
} from '../../../src/main/providers/ef/tier-pocketgamer'
import { providersFor } from '../../../src/main/providers/registry'
import { knownNames } from '../../../src/main/providers/known-names'
import { GAME_DATA } from '../../../src/shared/game-data'
import { TierListSchema } from '../../../src/shared/schemas'
import { KNOWN_SOURCES } from '../../../src/shared/sources'
import { disagreements, resolveTier, tierOrdinal } from '../../../src/shared/tiers'
import { tierCounts } from '../tier-counts'
import { fixture, json } from './ef'

const chars = parseEfCharacters(json('avatars.json'), json('locs.json'))
const game8 = parseEfGame8Tier(fixture('game8-tier.html'))
const pgPage = fixture('pocketgamer-tier.html')
const pg = parseEfPocketgamerTier(pgPage)
const lists = [game8, pg].map((l) => resolveTier(l, chars, 'ef'))
const nameOf = (id: string | null): string | undefined => chars.find((c) => c.id === id)?.name

describe('Game8', () => {
  it('reads the table of the characters', () => {
    expect(game8.modes.map((m) => m.mode)).toEqual(['Overall'])
    expect(tierCounts(game8.modes[0])).toEqual({ SS: 10, 'S+': 9, S: 7, A: 5, B: 4, C: 1 })
    expect(game8.modes[0].entries[0].sourceName).toBe('Arcane')
    expect(TierListSchema.safeParse(game8).success).toBe(true)
  })
  it('has the date and version of the page', () => {
    expect(game8.sourceUpdated).toMatch(/^2026-12-18T/)
    expect(game8.version).toBe('1.7')
  })
  it('throws when a label is lost, instead of reading the number next to it', () => {
    const page = fixture('game8-tier.html')
    expect(() => parseEfGame8Tier(page.replace('alt="SS Tier"', 'alt=""'))).toThrow(
      /Game8.*tier label/
    )
  })
  it('throws without the table', () =>
    expect(() => parseEfGame8Tier('<html></html>')).toThrow(/Game8/))
})

describe('PocketGamer', () => {
  it('has one mode per column', () => {
    expect(pg.modes.map((m) => m.mode)).toEqual(['DPS', 'Sub-DPS', 'Support', 'Tank'])
    expect(pg.modes.map((m) => m.entries.length)).toEqual([12, 10, 8, 7])
    expect(pg.modes.map((m) => m.tiers)).toEqual([
      ['S+', 'S', 'A'],
      ['S+', 'S', 'A', 'B', 'C'],
      ['S+', 'S', 'A'],
      ['S+', 'S', 'A', 'B', 'C']
    ])
    expect(TierListSchema.safeParse(pg).success).toBe(true)
  })
  it('names 35 characters: Arcane is in two columns, Pogranichnik in two under different file names', () => {
    const entries = lists[1].modes.flatMap((m) => m.entries)
    expect(new Set(pg.modes.flatMap((m) => m.entries.map((e) => e.sourceName))).size).toBe(36)
    expect(new Set(entries.map((e) => e.characterId)).size).toBe(35)
    const twice = entries
      .map((e) => nameOf(e.characterId))
      .filter((n, i, all) => all.indexOf(n) !== i)
    expect(twice.sort()).toEqual(['Arcane', 'Pogranichnik'])
  })
  it('has the date and version of the page', () => {
    expect(pg.sourceUpdated).toBe('2026-12-04T00:00:00.000Z')
    expect(pg.version).toBe('1.7.2')
  })
  it.each([
    ['https://x.test/na-1-2/pg-arknights-endfield-ch-flow.jpg', 'Flow'],
    ['https://x.test/na-1-2/pg-arkights-enfield-arcane_jpg_160.jpg', 'Arcane'],
    ['https://x.test/rossi-arknights-endfield-tier-list-image.jpg?v=2', 'Rossi'],
    ['https://x.test/last-rite-tier-list.jpg', 'Last Rite'],
    ['https://x.test/tier-list-image.jpg', 'tier-list-image']
  ])('%s is %s', (src, name) => expect(nameFromFile(src)).toBe(name))
  it('keeps a file name that is no known character, without a character', () => {
    const page = pgPage.replace(
      'pg-arknights-endfield-ch-si.jpg',
      'pg-arknights-endfield-ch-newcomer.jpg'
    )
    const entries = resolveTier(parseEfPocketgamerTier(page), chars, 'ef').modes[0].entries
    expect(entries.filter((e) => !e.characterId).map((e) => [e.sourceName, e.tier])).toEqual([
      ['Newcomer', 'S+']
    ])
  })
  it('throws when a label or the header of a column with characters is lost', () => {
    const blank = (text: string): string =>
      pgPage.replace(`<strong>${text}</strong>`, '<strong></strong>')
    expect(blank('S+')).not.toBe(pgPage)
    expect(() => parseEfPocketgamerTier(blank('S+'))).toThrow(/PocketGamer.*tier label/)
    expect(blank('Tank')).not.toBe(pgPage)
    expect(() => parseEfPocketgamerTier(blank('Tank'))).toThrow(/PocketGamer.*column/)
    expect(() =>
      parseEfPocketgamerTier(pgPage.replace(/<td>\s*<strong>Tank<\/strong>\s*<\/td>/, ''))
    ).toThrow(/PocketGamer.*column/)
  })
  it('keeps one or two pictures without an address in their tier and refuses more', () => {
    const blank = (n: number): string => {
      let left = n
      return pgPage.replace(/src="[^"]*"/g, (src) =>
        left-- > 0 ? (left % 2 ? 'src=""' : 'src="data:image/gif;base64,R0lG"') : src
      )
    }
    const [dps] = parseEfPocketgamerTier(blank(2)).modes
    expect(dps.entries).toHaveLength(12)
    expect(
      dps.entries.filter((e) => e.sourceName === 'Name missing at the source').map((e) => e.tier)
    ).toEqual(['S+', 'S+'])
    expect(() => parseEfPocketgamerTier(blank(3))).toThrow(/PocketGamer.*3/)
  })
  it('skips and logs a column without characters, unless it is one of the four roles', () => {
    const page = pgPage.replace(
      '<strong>Tank</strong></td>',
      '<strong>Tank</strong></td><td>Healer</td>'
    )
    expect(page).not.toBe(pgPage)
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(parseEfPocketgamerTier(page)).toEqual(pg)
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('Healer'))
    warn.mockRestore()
    expect(() =>
      parseEfPocketgamerTier(pgPage.replace('<strong>Tank</strong>', '<strong>Healer</strong>'))
    ).toThrow(/PocketGamer.*Tank/)
    const rows = pgPage
      .split(/(?=<tr)/)
      .map((r, i) =>
        i < 2 ? r : r.replace(/<td>(?:(?!<td)[\s\S])*<\/td>(?=\s*<\/tr>)/, '<td></td>')
      )
    expect(() => parseEfPocketgamerTier(rows.join(''))).toThrow(/PocketGamer.*Tank/)
  })
  /** The page with the first pictures of some columns replaced by one file. */
  const withFile = (file: string, perColumn: number[]): string => {
    const cells = pgPage.split(/(?=<img)/)
    const names = perColumn.flatMap((n, i) =>
      pg.modes[i].entries.slice(0, n).map((e) => e.sourceName)
    )
    const used = new Set<number>()
    for (const name of names) {
      const at = cells.findIndex(
        (c, i) => !used.has(i) && nameFromFile(/src="([^"]+)"/.exec(c)?.[1] ?? '') === name
      )
      expect(at).toBeGreaterThan(0)
      used.add(at)
      cells[at] = cells[at].replace(/src="[^"]+"/, `src="${file}"`)
    }
    return cells.join('')
  }
  const roster = knownNames(chars, GAME_DATA.ef.aliases)
  it.each([undefined, roster])(
    'a new operator may be in three columns, with or without the roster',
    (known) => {
      const { modes } = parseEfPocketgamerTier(withFile('ch-everywhere.jpg', [1, 1, 1]), known)
      expect(
        modes.map((m) => m.entries.filter((e) => e.sourceName === 'Everywhere').length)
      ).toEqual([1, 1, 1, 0])
    }
  )
  it.each([undefined, roster])(
    'a file used three times, twice in one column, is a placeholder',
    (known) => {
      expect(() => parseEfPocketgamerTier(withFile('coming-soon.jpg', [2, 1]), known)).toThrow(
        /PocketGamer: 3 characters without a name/
      )
      expect(() => parseEfPocketgamerTier(withFile('coming-soon.jpg', [2]), known)).not.toThrow()
    }
  )
  it('a known character is never a placeholder', () => {
    const { modes } = parseEfPocketgamerTier(withFile('ch-flow.jpg', [2, 1]), roster)
    expect(modes[1].entries.map((e) => e.sourceName)).toContain('Flow')
  })
  it('a file used three times in a column is a placeholder, not a character', () => {
    const page = pgPage.replace(
      /pg-arknights-endfield-ch-(flow|si)\.jpg|rossi-[\w-]+\.jpg/g,
      'coming-soon.jpg'
    )
    expect(() => parseEfPocketgamerTier(page)).toThrow(/PocketGamer: 3 characters without a name/)
  })
  it('throws for a tier without any character', () => {
    expect(() =>
      parseEfPocketgamerTier(pgPage.replace('</table>', '<tr><td>D</td><td></td></tr></table>'))
    ).toThrow(/PocketGamer.*"D".*blank/)
  })
  it('throws below 27 names or without the table', () => {
    const rows = pgPage.split(/(?=<tr)/)
    expect(() => parseEfPocketgamerTier(`${rows.slice(0, 3).join('')}</table></html>`)).toThrow(
      /14 entries/
    )
    expect(() => parseEfPocketgamerTier('<table><tr><td>Codes</td></tr></table>')).toThrow(
      /PocketGamer/
    )
  })
})

describe('a badge in a Game8 link', () => {
  it('before the picture of a known character is not its name', () => {
    const page = fixture('game8-tier.html').replace(
      'alt="Arknights Endfield - Arcane"',
      'alt="NEW"><img alt="Arknights Endfield - Arcane"'
    )
    expect(parseEfGame8Tier(page, knownNames(chars, GAME_DATA.ef.aliases))).toEqual(game8)
  })
})

describe('both lists', () => {
  it('every name is an operator and every tier is on the scale', () => {
    const entries = lists.flatMap((l) =>
      l.modes.flatMap((m) => m.entries.map((e) => ({ ...e, source: l.source })))
    )
    expect(entries.filter((e) => !e.characterId).map((e) => e.sourceName)).toEqual([])
    expect(entries.filter((e) => tierOrdinal('ef', e.source, e.tier) === null)).toEqual([])
  })
  it('disagree on three operators', () => {
    expect([...disagreements(lists)].map(nameOf).sort()).toEqual([
      'Ardelia',
      'Avywenna',
      'Chen Qianyu'
    ])
  })
  it('the providers are registered in the order of the known sources', () => {
    const ids = ['ef.characters', 'ef.tier.game8', 'ef.tier.pocketgamer', 'ef.tier.calculated']
    const lists = <T extends { kind: string }>(of: T[] = []): T[] =>
      of.filter((s) => s.kind === 'tier' || s.kind === 'characters')
    expect(lists(providersFor('ef')).map((p) => p.id)).toEqual(ids)
    expect(lists(KNOWN_SOURCES.ef).map((s) => s.id)).toEqual(ids)
  })
})
