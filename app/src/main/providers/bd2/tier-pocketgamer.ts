import * as cheerio from 'cheerio'
import { fetchText } from '../../http'
import { TierListSchema } from '../../../shared/schemas'
import { normalizeName } from '../../../shared/names'
import type { TierEntry, TierList } from '../../../shared/types'
import { clean, headingTier, pocketgamerList, requireAllTiers } from '../pocketgamer'
import { requireEmptyTier } from '../strict-list'
import type { Provider } from '../types'

const SOURCE_URL = 'https://www.pocketgamer.com/brown-dust-2/tier-list/'
const MIN_ENTRIES = 83

/**
 * PocketGamer Browndust 2 tier list page -> TierList: under the heading of each tier there are tables, either
 * "Character | Element | Explanation" with a costume per row or "Element | Characters" with names separated by commas.
 * A character is there with several costumes: resolveTier keeps the best one. Throws with fewer than 83 different names,
 * when a cell is blank, or when a table or its tier cannot be read or a tier is missing, so the old cache is kept.
 */
export function parseBd2PocketgamerTier(html: string): TierList {
  const $ = cheerio.load(html)
  const tiers: string[] = []
  const entries: TierEntry[] = []
  let heading = ''
  for (const el of $('h2, h3, table').toArray()) {
    if (el.tagName !== 'table') {
      heading = clean($(el).text())
      continue
    }
    const [head = [], ...rows] = $(el)
      .find('tr')
      .toArray()
      .map((row) => $(row).children().toArray().map((c) => clean($(c).text())))
    const columns = head.join('|')
    let cells: { text: string; names: string[] }[]
    // some rows are only a gap, without any cell
    const filled = rows.filter((row) => row.length > 0)
    if (/^Characters?\|Element\b/.test(columns))
      cells = filled.map(([text = '']) => ({ text, names: [text] }))
    else if (/^Element\|Characters?$/.test(columns))
      cells = filled.map(([, text = '']) => ({ text, names: text.split(',').map(clean) }))
    else if (/\btier\b/i.test(heading))
      throw new Error(`PocketGamer: unknown table "${columns.slice(0, 40)}" under "${heading.slice(0, 40)}" (layout changed?)`)
    else continue
    const tier = headingTier('bd2', heading)
    if (cells.length === 0) requireEmptyTier('PocketGamer', tier, '')
    if (!tiers.includes(tier)) tiers.push(tier)
    for (const cell of cells) {
      const names = cell.names.filter((n) => normalizeName(n))
      if (names.length === 0) requireEmptyTier('PocketGamer', tier, cell.text)
      entries.push(...names.map((sourceName) => ({ characterId: null, sourceName, tier })))
    }
  }
  requireAllTiers('bd2', tiers)
  return pocketgamerList('bd2', html, { sourceUrl: SOURCE_URL, tiers, entries, min: MIN_ENTRIES })
}

export const bd2TierPocketgamer: Provider<TierList> = {
  id: 'bd2.tier.pocketgamer',
  game: 'bd2',
  kind: 'tier',
  label: 'PocketGamer',
  sourceUrl: SOURCE_URL,
  schema: TierListSchema,
  fetch: async () => parseBd2PocketgamerTier(await fetchText(SOURCE_URL))
}
