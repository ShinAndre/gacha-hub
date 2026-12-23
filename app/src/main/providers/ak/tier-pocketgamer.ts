import * as cheerio from 'cheerio'
import { fetchText } from '../../http'
import { TierListSchema } from '../../../shared/schemas'
import type { TierList } from '../../../shared/types'
import { readPageDate } from '../page-date'
import type { Provider } from '../types'
import { clean, readClassTables } from './class-tier'

const SOURCE_URL = 'https://www.pocketgamer.com/arknights/tier-list/'

// The page had 41, 69, 39, 47, 44, 28, 35 and 39 readable names, 342 in all.
const MIN = {
  Vanguard: 30,
  Guard: 51,
  Defender: 29,
  Sniper: 35,
  Caster: 33,
  Medic: 21,
  Supporter: 26,
  Specialist: 29,
  total: 256
}

/** PocketGamer Arknights tier list page -> TierList, one mode per class; the page has no overall list. */
export function parseAkPocketgamerTier(html: string): TierList {
  const modes = readClassTables(html, { source: 'PocketGamer', min: MIN })
  const sourceUpdated = readPageDate(html)
  const label = html.search(/Updated on/i)
  const text = label < 0 ? '' : clean(cheerio.load(html.slice(label, label + 400)).text())
  const version = /^Updated on[^.]{0,60}?Version:?\s*(\d+(?:\.\d+)+)/i.exec(text)?.[1]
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
