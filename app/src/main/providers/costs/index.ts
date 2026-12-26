import { COSTS_VERSION, type CostPart, type Costs } from '../../../shared/costs'
import type { Character } from '../../../shared/types'
import { GAME_DATA } from '../../../shared/game-data'
import { BUILD_SOURCES } from '../../../shared/sources'
import { notThere } from '../added/pages'
import { buildPage } from '../../../shared/builds'
import {
  pageOf,
  parseAkLevels,
  hsrLeftOut,
  parseAnotherEdenLevels,
  parseEchocalypseLevels,
  parseHsrLevels,
  parseUpgradeCosts,
  rarityOnPage,
  site,
  type GetText
} from './gachagg'
import { ATLAS_PAGE } from '../fgo/data'
import { AK_FILES, parseAkFiles } from './ak-files'
import { CZN_LEVELS, parseCznLevels, sameStones } from './czn'
import { fgoCostsPage, parseFgoCosts } from './fgo'
import { LC_COSTS, parseLcCosts } from './lc'
import { kaptionPage, parseKaption } from './kaption'
import { parseOuterpediaCosts } from './outerpedia'
import { parsePlanner } from './planner'
import { parseWwCosts, parseWwLevels, WW_COSTS, WW_DATA, WW_FILES } from './ww'
import { parseZzzCosts, parseZzzLevels } from './zzz'

const GACHAGG = 'gacha.gg'
const OUTERPEDIA = 'https://outerpedia.com/en/guides/general-guides/heroes-growth'
/** Its own file, taken from the game: the guide does not write the EXP. */
const OUTERPEDIA_EXP =
  'https://raw.githubusercontent.com/Sevih/outerpedia/HEAD/data/generated/solver/exp-character.json'
const KAPTION = 'Kaption'
const ONE_ESPORTS = 'https://www.oneesports.gg/zenless-zone-zero/exp-level-60-investigator-log/'

export interface CostsNeeds {
  characters: Character[]
  getText: GetText
  /** for a file that is too large for a page */
  getLargeText: GetText
  /** pages of the builds of Game8, for the game whose costs are there */
  buildIndex: () => Promise<Record<string, string> | undefined>
}
type Found = Omit<Costs, 'characterId' | 'version'>
const links = (...urls: string[]): Costs['sources'] => urls.map((url) => ({ label: GACHAGG, url }))

const missing = (unknown: string[]): string[] =>
  unknown.length > 0 ? [`The source does not say what these take: ${unknown.join(', ')}.`] : []

/** Costs written on the page of the character, and those of its levels on the page of the whole game. */
async function withLevels<T extends Pick<Costs, 'goal' | 'parts' | 'notes'>>(
  c: Character,
  { characters, getText }: CostsNeeds,
  levels: (progression: string, page: string) => T,
  /** nothing on the page of the character is no trouble */
  levelsAlone = false
): Promise<T & Found> {
  const page = await pageOf(c, characters, getText)
  const all = site(c.game, 'progression')
  const [own, progression] = await Promise.all([getText(page), getText(all)])
  const base = levels(progression, own)
  const { parts, unknown } = parseUpgradeCosts(own)
  if (parts.length === 0 && !levelsAlone) throw notThere(`the costs of ${c.name}`, page)
  return {
    ...base,
    parts: [...base.parts, ...parts],
    notes: [...base.notes, ...missing(unknown)],
    sources: links(page, all)
  }
}

async function hsrCosts(c: Character, needs: CostsNeeds): Promise<Found> {
  const found = await withLevels(c, needs, parseHsrLevels)
  // the levels are the first part, and the only one that is not of the page
  const more = hsrLeftOut(c, found.parts.slice(1))
  if (more.length === 0) return found
  return {
    ...found,
    parts: [...found.parts, ...more],
    notes: [
      ...found.notes,
      `${GACHAGG} does not list ${more.map((p) => p.name).join(' and ')}: added here, as everyone of that path takes the same.`
    ]
  }
}

/**
 * Raised by finishing training missions, without spending anything: the files of the game have no cost for them, and
 * the wiki says how.
 */
const TRAINED: Record<string, string> = {
  char_4195_radian: 'https://prts.wiki/w/%E7%94%B5%E5%BC%A7'
}

async function akCosts(c: Character, needs: CostsNeeds): Promise<Found> {
  if (TRAINED[c.id])
    return {
      goal: 'Elite 2, level 90, with every skill and module',
      parts: [],
      notes: [
        'Nothing to spend: levels, promotions, skills and modules come from playing Integrated Strategies and from its training missions.'
      ],
      sources: [{ label: 'PRTS (in Chinese)', url: TRAINED[c.id] }]
    }
  const read = (html: string): ReturnType<typeof parseAkLevels> => parseAkLevels(html, c.rarity)
  const { fee, goal, parts, ...rest } = await withLevels(c, needs, read, true)
  // the page has nothing: those of one and two stars have only their levels
  if (c.rarity > 2 && parts.length === 1) {
    const [characters, items, modules] = await Promise.all([
      needs.getLargeText(AK_FILES.characters),
      needs.getText(AK_FILES.items),
      needs.getText(AK_FILES.modules)
    ])
    const own = parseAkFiles({ characters, items, modules }, c.id, fee)
    if (!own || own.parts.length === 0)
      throw notThere(`the costs of ${c.name}`, rest.sources[0].url)
    parts.push(...own.parts)
    rest.notes = own.free.map((m) => `${m}: the files of the game ask no materials for it.`)
    rest.sources = [rest.sources[1], { label: 'ArknightsGamedata', url: AK_FILES.characters }]
  }
  const has = (word: string): boolean => parts.some((p) => p.name.startsWith(word))
  const [first, ...others] = parts
  const extra = [
    has('Mastery') ? 'mastery' : has('Skill') ? 'skill level' : '',
    has('Module') ? 'module' : ''
  ].filter(Boolean)
  return {
    ...rest,
    goal: goal + (extra.length > 0 ? `, with every ${extra.join(' and ')}` : ''),
    // the page leaves out a promotion that takes only LMD
    parts:
      fee > 0 && !has('Promotion')
        ? [first, { name: 'Promotion', items: [{ name: 'LMD', count: fee }] }, ...others]
        : parts
  }
}

const isPotential = (p: CostPart): boolean => p.name.startsWith('Potential')

async function cznCosts(c: Character, { characters, getText }: CostsNeeds): Promise<Found> {
  const url = await pageOf(c, characters, getText)
  const [own, curve] = await Promise.all([getText(url), getText(CZN_LEVELS)])
  const { parts, unknown } = parseUpgradeCosts(own)
  if (parts.length === 0) throw notThere(`the costs of ${c.name}`, url)
  const { level, part } = parseCznLevels(curve)
  let borrowed: CostPart | undefined
  if (!parts.some(isPotential))
    for (const other of sameStones(c, characters).slice(0, 8)) {
      const page = await getText(await pageOf(other, characters, getText))
      borrowed = parseUpgradeCosts(page).parts.find(isPotential)
      if (borrowed) break
    }
  const potential = borrowed || parts.some(isPotential)
  return {
    goal: `level ${level}, with every ascension${potential ? ' and potential node' : ''}`,
    parts: [part, ...parts, ...(borrowed ? [borrowed] : [])],
    notes: [
      'The last two levels are opened by playing Sortie. Their Units are counted at the rate the developers gave to level 60.',
      ...(borrowed
        ? [
            `${GACHAGG} does not list its potential nodes yet: these are those of everybody of its element.`
          ]
        : []),
      ...(potential ? [] : ['The source does not list its potential nodes yet.']),
      ...missing(unknown)
    ],
    sources: [...links(url), { label: 'GachaData', url: CZN_LEVELS }]
  }
}

async function find(c: Character, needs: CostsNeeds): Promise<Found> {
  const { getText, characters } = needs
  switch (c.game) {
    case 'hsr':
      return hsrCosts(c, needs)
    case 'ak':
      return akCosts(c, needs)
    case 'ef':
    case 'sp': {
      const url = site(c.game, 'planner')
      const { found, ...own } = parsePlanner(await getText(url), c)
      if (found) return { ...own, sources: links(url) }
      if (c.game === 'sp') throw notThere(`the costs of ${c.name}`, url)
      const page = kaptionPage('ef', c.name)
      return {
        ...own,
        parts: [...own.parts, ...parseKaption(await getText(page))],
        sources: [{ label: KAPTION, url: page }, ...links(url)]
      }
    }
    case 'lc':
      return {
        ...parseLcCosts(await getText(LC_COSTS), c.rarity),
        sources: [{ label: 'GachaData', url: LC_COSTS }]
      }
    case 'zzz': {
      const url = buildPage((await needs.buildIndex()) ?? {}, c, characters, GAME_DATA.zzz.aliases)
      const [levels, page] = await Promise.all([getText(ONE_ESPORTS), url ? getText(url) : ''])
      const parts = page ? parseZzzCosts(page) : []
      // Game8 writes the materials of somebody new late
      const other = url && parts.length > 0 ? undefined : kaptionPage('zzz', c.name)
      return {
        goal: 'level 60, with every skill',
        parts: [parseZzzLevels(levels), ...(other ? parseKaption(await getText(other)) : parts)],
        notes: ['Smaller books do as well for the levels: only the EXP counts.'],
        sources: [
          other ? { label: KAPTION, url: other } : { label: 'Game8', url: url! },
          { label: 'ONE Esports', url: ONE_ESPORTS }
        ]
      }
    }
    case 'ww': {
      const index = (await needs.buildIndex()) ?? {}
      const url = buildPage(index, c, characters, GAME_DATA.ww.aliases)
      if (!url) throw notThere(`the costs of ${c.name}`, BUILD_SOURCES.ww.url)
      const [page, levels, potions] = await Promise.all([
        getText(url),
        getText(WW_FILES.levels),
        getText(WW_FILES.potions)
      ])
      const parts = parseWwCosts(page)
      if (parts.length === 0) throw notThere(`the costs of ${c.name}`, url)
      return {
        ...WW_COSTS,
        parts: [parseWwLevels(levels, potions), ...parts],
        sources: [
          { label: 'Game8', url },
          { label: 'WutheringWaves_Data', url: WW_DATA }
        ]
      }
    }
    case 'op': {
      const [guide, exp] = await Promise.all([getText(OUTERPEDIA), getText(OUTERPEDIA_EXP)])
      return {
        ...parseOuterpediaCosts(guide, c.rarity, exp),
        sources: [{ label: 'Outerpedia', url: OUTERPEDIA }]
      }
    }
    case 'fgo': {
      const url = fgoCostsPage(c.id)
      return {
        ...parseFgoCosts(await getText(url), c.id),
        sources: [{ label: 'Atlas Academy', url: `${ATLAS_PAGE}/${c.id}` }]
      }
    }
    case 'x-echocalypse':
      return withLevels(c, needs, (html, page) => parseEchocalypseLevels(html, rarityOnPage(page)))
    case 'x-another-eden': {
      const url = site(c.game, 'progression')
      return { ...parseAnotherEdenLevels(await getText(url), c.rarity), sources: links(url) }
    }
    case 'czn':
      return cznCosts(c, needs)
    default: {
      const url = await pageOf(c, characters, getText)
      const { parts, unknown } = parseUpgradeCosts(await getText(url))
      if (parts.length === 0) throw notThere(`the costs of ${c.name}`, url)
      return {
        goal: 'every step its page lists',
        parts,
        notes: ['Only what the page of the character lists is counted.', ...missing(unknown)],
        sources: links(url)
      }
    }
  }
}

export const costsOf = async (c: Character, needs: CostsNeeds): Promise<Costs> => ({
  version: COSTS_VERSION,
  characterId: c.id,
  ...(await find(c, needs))
})
