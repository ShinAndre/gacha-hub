import { TierListSchema } from '../../../shared/schemas'
import type { TierEntry, TierList } from '../../../shared/types'
import { fetchText } from '../../http'
import { parseGachaggTiers } from '../added/tier'
import { readGame8Tables, type Game8Table } from '../game8-tier'
import type { KnownNames } from '../known-names'
import { loadPage } from '../load-page'
import { readPageDate, requireEntries } from '../page-date'
import { pocketgamerList, requireAllTiers } from '../pocketgamer'
import { distinctNames, orderTiers, readTextTable, type AcceptNote } from '../tier-label'
import type { Provider } from '../types'
import { ROVERS } from './game8-list'

const GAME8_URL = 'https://game8.co/games/Wuthering-Waves/archives/454729'
const GACHAGG_URL = 'https://www.gacha.gg/wuthering-waves/tier-list'
const POCKETGAMER_URL = 'https://www.pocketgamer.com/wuthering-waves/tier-list/'

/** About three quarters of what each tab had in December 2026. */
const MIN_GAME8: Record<string, number> = {
  Overall: 46,
  'Main DPS': 24,
  'Sub-DPS': 24,
  Support: 7,
  'Tower of Adversity': 46,
  'Whimpering Wastes': 46
}
const MIN_GACHAGG = 43
const MIN_POCKETGAMER = 40

const nameFromAlt = (alt: string): string => alt.replace(/\s*Icon$/i, '')
/** A tab for each role; the two endgame modes are columns of one table. */
const TABLES: Game8Table[] = [
  ...['Overall', 'Main DPS', 'Sub-DPS', 'Support'].map((tab) => ({
    header: /^Tier Characters$/,
    mode: tab,
    tab,
    nameFromAlt
  })),
  ...['Tower of Adversity', 'Whimpering Wastes'].map((column) => ({
    header: /^Tier Tower of Adversity Whimpering Wastes$/,
    mode: column,
    column,
    nameFromAlt
  }))
]

/** Game8 Wuthering Waves tier list page -> TierList: the lists of the roles and of the endgame modes. */
export function parseWwGame8Tier(
  html: string,
  known?: KnownNames,
  acceptNote?: AcceptNote
): TierList {
  const modes = orderTiers('ww', 'Game8', readGame8Tables(html, TABLES, known, acceptNote))
  for (const m of modes)
    requireEntries(`Game8 (${m.mode})`, distinctNames(m.entries), MIN_GAME8[m.mode])
  const sourceUpdated = readPageDate(html)
  return {
    source: 'Game8',
    sourceUrl: GAME8_URL,
    modes,
    ...(sourceUpdated ? { sourceUpdated } : {})
  }
}

/** A list that ranks Rover as one gives the same place to the four forms, and says so. */
const everyRover = (entries: TierEntry[]): TierEntry[] =>
  entries.flatMap((e) =>
    /^Rover$/i.test(e.sourceName)
      ? ROVERS.map((characterId) => ({ ...e, characterId, note: [e.sourceName] }))
      : [e]
  )

export function parseWwGachaggTiers(html: string): TierList {
  const list = parseGachaggTiers(html, GACHAGG_URL)
  requireEntries('gacha.gg', distinctNames(list.modes.flatMap((m) => m.entries)), MIN_GACHAGG)
  return { ...list, modes: list.modes.map((m) => ({ ...m, entries: everyRover(m.entries) })) }
}

/**
 * PocketGamer Wuthering Waves tier list page -> TierList: a row for each tier, with the names one after the other. The
 * tables that follow describe only some of the characters, and not always in the same tier: they are not read.
 */
export function parseWwPocketgamerTier(
  html: string,
  known?: KnownNames,
  acceptNote?: AcceptNote
): TierList {
  const $ = loadPage(html, { sourceCodeLocationInfo: true })
  const { tiers, entries } = readTextTable(
    'PocketGamer',
    $,
    /^Tier\|Characters?$/i,
    known,
    acceptNote
  )
  requireAllTiers('ww', tiers, acceptNote)
  return pocketgamerList('ww', html, {
    sourceUrl: POCKETGAMER_URL,
    modes: [{ mode: 'Overall', tiers, entries: everyRover(entries) }],
    min: MIN_POCKETGAMER
  })
}

const provider = (
  id: string,
  label: string,
  sourceUrl: string,
  parse: typeof parseWwGame8Tier
): Provider<TierList> => ({
  id: `ww.tier.${id}`,
  game: 'ww',
  kind: 'tier',
  label,
  sourceUrl,
  schema: TierListSchema,
  fetch: async (known, acceptNote) => parse(await fetchText(sourceUrl), known, acceptNote)
})

export const wwTierGame8 = provider('game8', 'Game8', GAME8_URL, parseWwGame8Tier)
export const wwTierGachagg = provider('gachagg', 'gacha.gg', GACHAGG_URL, parseWwGachaggTiers)
export const wwTierPocketgamer = provider(
  'pocketgamer',
  'PocketGamer',
  POCKETGAMER_URL,
  parseWwPocketgamerTier
)
