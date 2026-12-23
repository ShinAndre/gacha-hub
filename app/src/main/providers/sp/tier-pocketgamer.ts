import * as cheerio from 'cheerio'
import { fetchText } from '../../http'
import { TierListSchema } from '../../../shared/schemas'
import type { TierList } from '../../../shared/types'
import { clean, pocketgamerList } from '../pocketgamer'
import { requireEmptyTier } from '../strict-list'
import { readTextRows } from '../tier-label'
import type { Provider } from '../types'

const SOURCE_URL = 'https://www.pocketgamer.com/silver-palace/tier-list/'
const MIN_ENTRIES = 15

/**
 * PocketGamer Silver Palace tier list page -> TierList: the table "Tier | Name", names separated by commas.
 * Throws with fewer than 15 names, when a tier is blank or when one cannot be read (see readTextRows), so the old cache is kept.
 */
export function parseSpPocketgamerTier(html: string): TierList {
  const $ = cheerio.load(html)
  const cellsOf = (row: Parameters<typeof $>[0]): string[] =>
    $(row)
      .children()
      .toArray()
      .map((c) => clean($(c).text()))
  const table = $('table')
    .toArray()
    .find((t) => /^Tier\|(Name|Character)s?$/.test(cellsOf($(t).find('tr').first()).join('|')))
  const rows = table ? $(table).find('tr').toArray().slice(1).map(cellsOf) : []
  for (const [label = '', names = '', ...rest] of rows) {
    if (label && !names) requireEmptyTier('PocketGamer', label, names)
    if (rest.some(Boolean)) throw new Error(`PocketGamer: tier "${label}" has another column (layout changed?)`)
  }
  const { tiers, entries } = readTextRows('PocketGamer', rows.map(([label = '', names = '']) => [label, names]))
  return pocketgamerList('sp', html, { sourceUrl: SOURCE_URL, tiers, entries, min: MIN_ENTRIES })
}

export const spTierPocketgamer: Provider<TierList> = {
  id: 'sp.tier.pocketgamer',
  game: 'sp',
  kind: 'tier',
  label: 'PocketGamer',
  sourceUrl: SOURCE_URL,
  schema: TierListSchema,
  fetch: async () => parseSpPocketgamerTier(await fetchText(SOURCE_URL))
}
