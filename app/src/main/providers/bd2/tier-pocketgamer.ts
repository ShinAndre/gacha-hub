import * as cheerio from 'cheerio'
import { fetchText } from '../../http'
import { TierListSchema } from '../../../shared/schemas'
import { normalizeName } from '../../../shared/names'
import type { TierEntry, TierList } from '../../../shared/types'
import type { KnownNames } from '../known-names'
import { headingTier, pocketgamerList, requireAllTiers } from '../pocketgamer'
import { clean, requireClosed, requireEmptyTier, skipNotes, type AcceptNote } from '../tier-label'
import type { Provider } from '../types'

const SOURCE_URL = 'https://www.pocketgamer.com/brown-dust-2/tier-list/'
const MIN_ENTRIES = 83

/**
 * PocketGamer Browndust 2 tier list page -> TierList: under the heading of each tier there are tables, either
 * "Character | Element | Explanation" with a costume per row or "Element | Characters" with names separated by commas.
 * A character is there with several costumes: resolveTier keeps the best one. Throws with fewer than 83 different names,
 * when a cell is blank, when a row has more or fewer cells than the header, when the table of a tier cannot be read,
 * when a tier is missing or when a table that is under no tier has other characters (see skipNotes), so the old cache
 * is kept.
 */
export function parseBd2PocketgamerTier(html: string, known?: KnownNames, acceptNote?: AcceptNote): TierList {
  const $ = cheerio.load(html, { sourceCodeLocationInfo: true })
  const tiers: string[] = []
  const entries: TierEntry[] = []
  const unread: string[][] = []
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
    requireClosed('PocketGamer', el)
    const odd = filled.find((row) => row.length !== head.length)
    if (odd)
      throw new Error(`PocketGamer: ${odd.length} cells instead of ${head.length} at "${odd.join(' | ').slice(0, 60)}" (layout changed?)`)
    const tier = headingTier(heading)
    if (!tier) {
      unread.push([heading, cells.flatMap((c) => c.names).join(', ')])
      continue
    }
    if (cells.length === 0) requireEmptyTier('PocketGamer', tier, '')
    if (!tiers.includes(tier)) tiers.push(tier)
    for (const cell of cells) {
      const names = cell.names.filter((n) => normalizeName(n))
      if (names.length === 0) requireEmptyTier('PocketGamer', tier, cell.text)
      entries.push(...names.map((sourceName) => ({ characterId: null, sourceName, tier })))
    }
  }
  skipNotes('PocketGamer', unread, entries, known, acceptNote)
  requireAllTiers('bd2', tiers)
  return pocketgamerList('bd2', html, { sourceUrl: SOURCE_URL, modes: [{ mode: 'Overall', tiers, entries }], min: MIN_ENTRIES })
}

export const bd2TierPocketgamer: Provider<TierList> = {
  id: 'bd2.tier.pocketgamer',
  game: 'bd2',
  kind: 'tier',
  label: 'PocketGamer',
  sourceUrl: SOURCE_URL,
  schema: TierListSchema,
  fetch: async (known, acceptNote) => parseBd2PocketgamerTier(await fetchText(SOURCE_URL), known, acceptNote)
}
