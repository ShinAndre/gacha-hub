import type { Costs } from '../../../shared/costs'
import type { Character } from '../../../shared/types'
import { GAME_DATA } from '../../../shared/game-data'
import { notThere } from '../added/pages'
import { buildPage } from '../../../shared/builds'
import {
  pageOf,
  parseAkLevels,
  hsrLeftOut,
  parseAnotherEdenLevels,
  parseBd2Levels,
  parseEchocalypseLevels,
  parseHsrLevels,
  parseUpgradeCosts,
  rarityOnPage,
  site,
  type GetText
} from './gachagg'
import { parseOuterpediaCosts } from './outerpedia'
import { parsePlanner } from './planner'
import { parseZzzCosts, parseZzzLevels } from './zzz'

const GACHAGG = 'gacha.gg'
const OUTERPEDIA = 'https://outerpedia.com/en/guides/general-guides/heroes-growth'
const ONE_ESPORTS = 'https://www.oneesports.gg/zenless-zone-zero/exp-level-60-investigator-log/'

export interface CostsNeeds {
  characters: Character[]
  getText: GetText
  /** pages of the builds of Game8, for the game whose costs are there */
  buildIndex: () => Promise<Record<string, string> | undefined>
}
type Found = Omit<Costs, 'characterId'>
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

async function akCosts(c: Character, needs: CostsNeeds): Promise<Found> {
  // those of one and two stars have only their levels
  const read = (html: string): ReturnType<typeof parseAkLevels> => parseAkLevels(html, c.rarity)
  const { fee, goal, parts, ...rest } = await withLevels(c, needs, read, c.rarity <= 2)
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
      const found = parsePlanner(await getText(url), c)
      if (!found) throw notThere(`the costs of ${c.name}`, url)
      return { ...found, sources: links(url) }
    }
    case 'bd2': {
      const url = site(c.game, 'progression')
      return { ...parseBd2Levels(await getText(url), c), sources: links(url) }
    }
    case 'zzz': {
      const url = buildPage((await needs.buildIndex()) ?? {}, c, characters, GAME_DATA.zzz.aliases)
      if (!url) throw notThere(`the costs of ${c.name}`, 'https://game8.co/')
      const [page, levels] = await Promise.all([getText(url), getText(ONE_ESPORTS)])
      const parts = parseZzzCosts(page)
      if (parts.length === 0) throw notThere(`the costs of ${c.name}`, url)
      return {
        goal: 'level 60, with every skill',
        parts: [parseZzzLevels(levels), ...parts],
        notes: ['Smaller books do as well for the levels: only the EXP counts.'],
        sources: [
          { label: 'Game8', url },
          { label: 'ONE Esports', url: ONE_ESPORTS }
        ]
      }
    }
    case 'x-outerplane':
      return {
        ...parseOuterpediaCosts(await getText(OUTERPEDIA), c.rarity),
        sources: [{ label: 'Outerpedia', url: OUTERPEDIA }]
      }
    case 'x-echocalypse':
      return withLevels(c, needs, (html, page) => parseEchocalypseLevels(html, rarityOnPage(page)))
    case 'x-another-eden': {
      const url = site(c.game, 'progression')
      return { ...parseAnotherEdenLevels(await getText(url), c.rarity), sources: links(url) }
    }
    default: {
      const url = await pageOf(c, characters, getText)
      const { parts, unknown } = parseUpgradeCosts(await getText(url))
      if (parts.length === 0) throw notThere(`the costs of ${c.name}`, url)
      const found = { parts, sources: links(url) }
      if (c.game !== 'czn')
        return {
          ...found,
          goal: 'every step its page lists',
          notes: ['Only what the page of the character lists is counted.', ...missing(unknown)]
        }
      const potential = parts.some((p) => p.name.startsWith('Potential'))
      return {
        ...found,
        goal: potential ? 'every ascension and potential node' : 'every ascension',
        notes: [
          'The EXP of the levels is not counted, as no source gives it.',
          ...(potential ? [] : ['The source does not list its potential nodes yet.']),
          ...missing(unknown)
        ]
      }
    }
  }
}

export const costsOf = async (c: Character, needs: CostsNeeds): Promise<Costs> => ({
  characterId: c.id,
  ...(await find(c, needs))
})
