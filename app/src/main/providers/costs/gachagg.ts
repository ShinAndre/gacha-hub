import { addUp, gachaggSlug, type CostItem, type CostPart, type Costs } from '../../../shared/costs'
import { GACHAGG } from '../../../shared/added-games'
import { isAddedId } from '../../../shared/added-id'
import { GAME_DATA } from '../../../shared/game-data'
import { characterFinder } from '../../../shared/names'
import type { Character, GameId } from '../../../shared/types'
import { fetchRosterPages, parseRosterPages } from '../gachagg'
import { loadPage } from '../load-page'
import { clean } from '../tier-label'
import { costPart, tableUnder, toCount } from './tables'

export type GetText = (url: string) => Promise<string>

const SOURCE = 'gacha.gg'
export const site = (game: GameId, page: string): string =>
  `${GACHAGG}/${gachaggSlug(game)}/${page}`

/** Paid with copies of the character. "Bio-Chip" and "Memory Code" carry its name. */
const COPIES = /^(?:Star-up|Limit breaks?)$/i

/** The pictures of the site come through its resizer: the address of the picture itself is in there. */
function iconOf(src: string | undefined): string | undefined {
  const path = src && (/[?&]url=([^&]+)/.exec(src)?.[1] ?? src)
  const own = path && decodeURIComponent(path)
  return own?.startsWith('/img/') ? GACHAGG + own : undefined
}

export interface UpgradeCosts {
  parts: CostPart[]
  /** things the site names without their cost */
  unknown: string[]
}

/** "Upgrade costs" on the page of a character: a box for each thing to raise, a line for each step. Empty without it. */
export function parseUpgradeCosts(html: string): UpgradeCosts {
  const $ = loadPage(html)
  const found: UpgradeCosts = { parts: [], unknown: [] }
  const heading = $('h2').filter((_, h) => clean($(h).text()) === 'Upgrade costs')
  if (heading.length === 0) return found
  const boxes = heading.first().parent().next().find('section').toArray()
  if (boxes.length === 0) throw new Error(`${SOURCE}: no upgrade costs (layout changed?)`)
  for (const box of boxes) {
    const name = clean($(box).find('h3').first().text())
    if (!name) throw new Error(`${SOURCE}: upgrade costs without a name (layout changed?)`)
    // the sum of the others
    if (name === 'Totals') continue
    const items = $(box)
      .find('li .inline-flex')
      .toArray()
      .map((e): CostItem => {
        const text = /^(.+?)\s*×\s*([\d,]+)$/.exec(clean($(e).text()))
        if (!text) throw new Error(`${SOURCE}: a cost without an amount (layout changed?)`)
        const icon = iconOf($(e).find('img').attr('src'))
        return { name: text[1], count: toCount(text[2]), ...(icon ? { icon } : {}) }
      })
    if (items.length > 0)
      found.parts.push(costPart(name, addUp([items]), COPIES.test(name) ? true : undefined))
    else if ($(box).text().includes('×'))
      throw new Error(`${SOURCE}: upgrade costs that cannot be read (layout changed?)`)
    else found.unknown.push(name)
  }
  return found
}

/**
 * Page of a character. The games whose list is of another site are looked for by name;
 * somebody new may have a page and not be on the list yet.
 */
export async function pageOf(
  character: Character,
  characters: Character[],
  getText: GetText
): Promise<string> {
  const { game, id } = character
  if (isAddedId(game) || game === 'czn' || game === 'sp')
    return site(game, `characters/${encodeURIComponent(id)}`)
  const entries = parseRosterPages(await fetchRosterPages(gachaggSlug(game), getText))
  const find = characterFinder(characters, GAME_DATA[game].aliases)
  const entry =
    entries.find((e) => {
      const found = find(e.name)
      return found?.character.id === id && !found.other
    }) ?? entries.find((e) => find(e.name)?.character.id === id)
  const slug = entry?.slug ?? character.name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-')
  return site(game, `characters/${encodeURIComponent(slug.replace(/^-|-$/g, ''))}`)
}

type Levels = Pick<Costs, 'goal' | 'parts' | 'notes'>

/** Star Rail asks for these Credits for each Traveler's Guide, and for a tenth of the EXP of the smaller books. */
const CREDITS_PER_GUIDE = 2000

export function parseHsrLevels(html: string): Levels {
  const top = tableUnder(loadPage(html), /^Character EXP$/).at(-1)!
  const guides = toCount(top.cells["Traveler's Guide"] ?? '')
  return {
    goal: `${top.key.replace('Lv.', 'level')}, with every trace`,
    parts: [
      costPart('Levels', [
        { name: "Traveler's Guide", count: guides },
        { name: 'Credit', count: guides * CREDITS_PER_GUIDE }
      ])
    ],
    notes: [`The levels need ${top.cells['Total EXP']} EXP: smaller books do as well.`]
  }
}

/**
 * Skill of the Elation path, by the Credits of the Basic ATK (the Trailblazer has less than the others), in the order of the things of the Basic ATK: Credits, then trace materials and
 * drops of the enemies from the first tier to the third.
 */
const ELATION_SKILL: Partial<Record<number, number[]>> = {
  144_000: [416_000, 2, 6, 9, 8, 18, 8],
  180_000: [520_000, 3, 7, 12, 11, 24, 14]
}

/**
 * What the pages of Star Rail leave out: skill and talent of the memosprite, which take as much as the Basic ATK, and
 * the skill of the Elation. Checked against the files of the game for all their 15 characters (December 2026).
 */
export function hsrLeftOut({ path }: Character, parts: CostPart[]): CostPart[] {
  if (path !== 'Memory' && path !== 'Elation') return []
  // ascension, Basic ATK, skill, ultimate, talent, traces: with more, the site has them now
  if (parts.length > 6) return []
  const basic = parts[1]?.items ?? []
  const elation = ELATION_SKILL[basic[0]?.count]
  if (parts.length < 6 || basic.length !== 7 || basic[0].name !== 'Credit')
    throw new Error(`${SOURCE}: other skills than expected (layout changed?)`)
  if (path === 'Memory')
    return ['Memosprite skill', 'Memosprite talent'].map((name) => costPart(name, basic))
  if (!elation) throw new Error(`${SOURCE}: other costs than expected (has the game changed?)`)
  return [
    costPart(
      'Elation skill',
      basic.map((item, i) => ({ ...item, count: elation[i] }))
    )
  ]
}

export function parseAkLevels(html: string, rarity: number): Levels & { fee: number } {
  const rows = tableUnder(loadPage(html), /^By promotion$/).filter((r) => r.key === `${rarity}★`)
  if (rows.length === 0) throw new Error(`${SOURCE}: no levels for ${rarity} stars`)
  const sum = (column: string): number =>
    rows.reduce((n, { cells }) => n + (/\d/.test(cells[column]) ? toCount(cells[column]) : 0), 0)
  const last = rows.at(-1)!.cells
  return {
    goal:
      rows.length > 1
        ? `${last['Promotion']}, level ${last['Level cap']}`
        : `level ${last['Level cap']}`,
    parts: [
      costPart('Levels', [
        { name: 'Operator EXP', count: sum('EXP') },
        { name: 'LMD', count: sum('LMD') }
      ])
    ],
    notes: [],
    fee: sum('Promotion fee')
  }
}

/** "Augment Treaty x110, Something x2" */
const listed = (text: string): CostItem[] =>
  text.split(/,\s+(?=\D)/).flatMap((t) => {
    const m = /^(.+?)\s*x\s*([\d,]+)$/.exec(t.trim())
    return m ? [{ name: m[1], count: toCount(m[2]) }] : []
  })

export function parseEchocalypseLevels(html: string, rarity: string): Levels {
  const $ = loadPage(html)
  const top = tableUnder($, /^Levels$/).at(-1)!
  const tiers = tableUnder($, new RegExp(`^${rarity} Cases: T0`))
  const soul = rarity === 'MR' ? tableUnder($, /^MR Soul$/) : []
  return {
    goal: `level ${top.key} and advancement ${tiers.at(-1)!.key}`,
    parts: [
      costPart('Levels', [{ name: 'EXP', count: toCount(top.cells['Total EXP'] ?? '') }]),
      costPart(
        'Advancement',
        addUp(
          tiers.map(({ cells }) => [
            { name: 'Coins', count: toCount(cells['Coins'] ?? '') },
            ...listed(cells['Materials'] ?? '')
          ])
        ).filter((i) => i.count > 0)
      ),
      ...(soul.length > 0
        ? [costPart('Soul', addUp(soul.map((r) => listed(r.cells['Cost'] ?? ''))))]
        : [])
    ],
    notes: []
  }
}

export function parseAnotherEdenLevels(html: string, rarity: number): Levels {
  const $ = loadPage(html)
  const upTo = <T extends { key: string }>(rows: T[]): T[] =>
    rows.filter((r) => Number(/^(\d)★/.exec(r.key)?.[1] ?? 9) <= rarity)
  const ranks = upTo(tableUnder($, /^Class ranks and costs$/))
  const boards = upTo(tableUnder($, /^Skill boards$/))
  const cap = ranks.at(-1)?.cells['Level cap']
  const level = tableUnder($, /^EXP to each level$/).find((r) => r.key === cap)
  if (!cap || !level) throw new Error(`${SOURCE}: no levels for ${rarity} stars (layout changed?)`)
  const tomes = (text: string): CostItem[] =>
    text.split(', ').map((t) => {
      const m = /^([\d,]+) (.+)$/.exec(t)
      if (!m) throw new Error(`${SOURCE}: "${t}" is no cost (layout changed?)`)
      return { name: m[2].replace(/^class Tomes?$/, 'Tome of its class'), count: toCount(m[1]) }
    })
  return {
    goal: `${rarity}★ class, ${cap.replace('Lv.', 'level')}, with every skill board`,
    parts: [
      costPart('Levels', [{ name: 'EXP', count: toCount(level.cells['Total EXP'] ?? '') }]),
      costPart('Class changes', addUp(ranks.map((r) => tomes(r.cells['Class change'] ?? '')))),
      costPart('Skill boards', [
        {
          name: 'SP',
          count: boards.reduce((n, r) => n + toCount(r.cells['SP to finish'] ?? ''), 0)
        }
      ])
    ],
    notes: [
      'Counted from the lowest class: a character met at a higher one needs less.',
      'The EXP is that of most characters, and the SP that of a typical skill board.'
    ]
  }
}

const plus = (text: string): CostItem[] =>
  text.split(' + ').map((t) => {
    const m = /^([\d,]+)\s+(.+)$/.exec(t.trim())
    if (!m) throw new Error(`${SOURCE}: "${t}" is no cost (layout changed?)`)
    return { name: m[2].replace(/^★\d /, ''), count: toCount(m[1]) }
  })

/** Brown Dust 2: the pages of the costumes have no costs, only that of the whole game has. */
/**
 * EXP to each level cap of Browndust 2, in the tables of the game (December 2026). gacha.gg does not have it, and the
 * wiki of the game rounds it: 1,505,400 to level 100.
 */
const BD2_EXP: Record<string, number> = { 60: 224_651, 80: 716_095, 100: 1_504_810 }
/**
 * Engraving of each of the three stats, then awakening, by rarity: the wiki of the game and its tables agree. The
 * guide of gacha.gg has older amounts.
 */
const BD2_ENGRAVING: Record<number, { scrolls: number; essence: number; gold: number }> = {
  3: { scrolls: 222, essence: 60, gold: 600_000 },
  4: { scrolls: 296, essence: 80, gold: 800_000 },
  5: { scrolls: 370, essence: 100, gold: 1_000_000 }
}
const BD2_AWAKENING: Record<number, { elixirs: number; gold: number }> = {
  3: { elixirs: 120, gold: 300_000 },
  4: { elixirs: 160, gold: 400_000 },
  5: { elixirs: 200, gold: 500_000 }
}

export function parseBd2Levels(html: string, { rarity, aliases = [] }: Character): Levels {
  const $ = loadPage(html)
  const text = clean($('main article').first().text() || $('main').text())
  const body = text.slice(text.indexOf(`${rarity}-star characters`))
  const ends = [body.indexOf('-star characters', 20), body.indexOf('Costume levels')]
  const own = body.slice(0, Math.min(...ends.filter((i) => i > 0)))
  const steps = [
    ...own.matchAll(/Stage \d: level cap (\d+)\s*(\d+ ★\d Rank-up Star \+ [\d,]+ Gold)/g)
  ]
  const tree = $('dt')
    .filter((_, d) => clean($(d).text()).startsWith(`${rarity}-star costume`))
    .first()
    .next('dd')
  const burst = /Burst 1\s*([\d,]+ Gold \+ [\d,]+ Spark of Rampage)/.exec(text)?.[1]
  if (steps.length === 0 || tree.length === 0 || !burst)
    throw new Error(`${SOURCE}: no costs of the levels (layout changed?)`)
  const times = (items: CostItem[], n: number): CostItem[] =>
    items.map((i) => ({ ...i, count: i.count * n }))
  const costumes = aliases.length || 1
  const cap = steps.at(-1)![1]
  const [exp, engraving, awakening] = [BD2_EXP[cap], BD2_ENGRAVING[rarity], BD2_AWAKENING[rarity]]
  if (!exp || !engraving || !awakening)
    throw new Error(`${SOURCE}: level ${cap} with ${rarity} stars (has the game changed?)`)
  const [gold, spark] = times(plus(burst), 3)
  return {
    goal: `level ${cap}, engraved and awakened, with the skill tree of ${costumes === 1 ? 'its costume' : `all its ${costumes} costumes`}`,
    parts: [
      costPart('Levels', [{ name: 'EXP', count: exp }]),
      costPart('Rank-ups', addUp(steps.map((s) => plus(s[2])))),
      costPart('Engraving', [
        { name: 'Engraving Scroll', count: engraving.scrolls * 3 },
        ...['Life', 'Strength', 'Perseverance'].map((stat) => ({
          name: `Essence of ${stat}`,
          count: engraving.essence
        })),
        { name: 'Gold', count: engraving.gold * 3 }
      ]),
      costPart('Awakening', [
        { name: 'Awakening Elixir', count: awakening.elixirs },
        { name: 'Gold', count: awakening.gold }
      ]),
      costPart(
        costumes === 1 ? 'Skill tree of the costume' : `Skill trees of ${costumes} costumes`,
        times(plus(clean(tree.text()).replace("the costume's element", 'its element')), costumes)
      ),
      costPart(
        costumes === 1 ? 'Costume to +5' : `${costumes} costumes to +5`,
        [{ name: 'Costume Design', count: 5 * costumes }],
        true
      )
    ],
    notes: [
      `A costume with Burst needs ${gold.count.toLocaleString('en-US')} Gold and ${spark.count} ${spark.name} more.`,
      `The EXP is worth ${Math.ceil(exp / 2000).toLocaleString('en-US')} Red Slimes: smaller ones do as well.`
    ]
  }
}

/** Rarity as the page of a case of Echocalypse writes it: its list does not have it. */
export function rarityOnPage(html: string): string {
  const $ = loadPage(html)
  const label = $('span')
    .filter((_, s) => clean($(s).text()) === 'Rarity')
    .first()
  const rarity = clean(label.next().text())
  if (!/^(?:R|SR|SSR|UR|MR)$/.test(rarity))
    throw new Error(`${SOURCE}: "${rarity}" is no rarity (layout changed?)`)
  return rarity
}
