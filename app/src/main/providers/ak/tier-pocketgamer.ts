import * as cheerio from 'cheerio'
import { fetchText } from '../../http'
import { TierListSchema } from '../../../shared/schemas'
import type { TierList } from '../../../shared/types'
import { readPageDate } from '../page-date'
import type { Provider } from '../types'
import { clean, readClassTables } from './class-tier'

const SOURCE_URL = 'https://www.pocketgamer.com/arknights/tier-list/'

// The page had 41, 70, 39, 47, 44, 28, 35 and 39 operators, 343 in all.
const MIN = {
  Vanguard: 30,
  Guard: 52,
  Defender: 29,
  Sniper: 35,
  Caster: 33,
  Medic: 21,
  Supporter: 26,
  Specialist: 29,
  total: 257
}

/**
 * Names the page writes without the comma between them. A full stop cannot be taken for a comma everywhere:
 * "Mr. Nothing" is one operator. Chongyue and Utage are two guards that the page names nowhere else.
 */
const JOINED_NAMES: Record<string, string[]> = {
  'Croissant. Cuora': ['Croissant', 'Cuora'],
  'Chongyue Utage': ['Chongyue', 'Utage']
}

/** The names are typed by hand. A lone small letter ("`k") is a slip, not a name; "W" is an operator. */
function splitNames(cell: string): string[] {
  return cell
    .split(',')
    .map(clean)
    .filter((name) => !/^\W*[a-z]$/.test(name))
    .flatMap((name) => (Object.hasOwn(JOINED_NAMES, name) ? JOINED_NAMES[name] : [name]))
}

/** PocketGamer Arknights tier list page -> TierList, one mode per class; the page has no overall list. */
export function parseAkPocketgamerTier(html: string): TierList {
  const modes = readClassTables(html, { source: 'PocketGamer', min: MIN, splitNames })
  const sourceUpdated = readPageDate(html)
  const text = clean(cheerio.load(html)('body').text())
  const version = /Updated on[^.]{0,60}?Version:?\s*(\d+(?:\.\d+)+)/i.exec(text)?.[1]
  return {
    source: 'PocketGamer',
    sourceUrl: SOURCE_URL,
    modes,
    ...(sourceUpdated ? { sourceUpdated } : {}),
    ...(version ? { version } : {})
  }
}

export const akTierPocketgamer: Provider<TierList> = {
  id: 'ak.tier.pocketgamer',
  game: 'ak',
  kind: 'tier',
  label: 'PocketGamer',
  sourceUrl: SOURCE_URL,
  schema: TierListSchema,
  fetch: async () => parseAkPocketgamerTier(await fetchText(SOURCE_URL))
}
