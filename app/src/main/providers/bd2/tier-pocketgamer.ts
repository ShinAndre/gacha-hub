import { fetchText } from '../../http'
import { TierListSchema } from '../../../shared/schemas'
import { normalizeName } from '../../../shared/names'
import type { TierEntry, TierList } from '../../../shared/types'
import type { KnownNames } from '../known-names'
import { headingTier, pocketgamerList, requireAllTiers } from '../pocketgamer'
import { clean, requireClosed, requireEmptyTier, skipNotes, type AcceptNote } from '../tier-label'
import type { Provider } from '../types'
import { loadPage } from '../load-page'

const SOURCE_URL = 'https://www.pocketgamer.com/brown-dust-2/tier-list/'
const MIN_ENTRIES = 83

/** Words of the column "Element": "Dark", "Phys/Water", "Light Magic", "Magic-type". */
const ELEMENT_WORDS = new Set([
  'fire',
  'water',
  'wind',
  'light',
  'dark',
  'phys',
  'physical',
  'magic',
  'type',
  'support'
])
const isElement = (cell = ''): boolean => {
  const words = cell
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean)
  return words.length > 0 && words.every((w) => ELEMENT_WORDS.has(w))
}

/** A row without the empty cells that go beyond the first `width`. */
function trimRow(row: string[], width: number): string[] {
  let end = row.length
  while (end > width && !row[end - 1]) end--
  return row.slice(0, end)
}

/**
 * Whether the name is in the first cell of a row "Character | Element | Explanation", in a table with `width` columns.
 * The explanation may be missing, but not the name: the element would be taken for it.
 */
const isCostumeRow = (row: string[], width: number): boolean =>
  !isElement(row[0]) &&
  row.length <= width &&
  (row.length >= Math.min(width, 3) || (row.length === 2 && isElement(row[1])))

/**
 * PocketGamer Browndust 2 tier list page -> TierList: under the heading of each tier there are tables, either
 * "Character | Element | Explanation" with a costume per row or "Element | Characters" with names separated by commas.
 * A character is there with several costumes: resolveTier keeps the best one. Throws with fewer than 83 different names,
 * when a cell is blank, when the table of a tier cannot be read, when a tier is missing or when a table that is under
 * no tier, or a row whose cells do not fit the header, has other characters (see skipNotes), so the old cache is kept.
 */
export function parseBd2PocketgamerTier(
  html: string,
  known?: KnownNames,
  acceptNote?: AcceptNote
): TierList {
  const $ = loadPage(html, { sourceCodeLocationInfo: true })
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
      .map((row) =>
        $(row)
          .children()
          .toArray()
          .map((c) => clean($(c).text()))
      )
    const columns = trimRow(head, 0).join('|')
    let cells: { text: string; names: string[] }[]
    let odd: string[][]
    // some rows are only a gap, without any cell
    const filled = rows.filter((row) => row.length > 0)
    if (/^Characters?\|Element\b/.test(columns)) {
      const trimmed = filled.map((row) => trimRow(row, head.length))
      cells = trimmed
        .filter((row) => isCostumeRow(row, head.length))
        .map(([text]) => ({ text, names: [text] }))
      odd = trimmed.filter((row) => !isCostumeRow(row, head.length))
    } else if (/^Element\|Characters?$/.test(columns)) {
      const trimmed = filled.map((row) => trimRow(row, 2))
      cells = trimmed
        .filter((row) => row.length === 2)
        .map(([, text]) => ({ text, names: text.split(',').map(clean) }))
      odd = trimmed.filter((row) => row.length !== 2)
    } else if (/\btier\b/i.test(heading)) {
      throw new Error(
        `PocketGamer: unknown table "${columns.slice(0, 40)}" under "${heading.slice(0, 40)}" (layout changed?)`
      )
    } else continue
    requireClosed('PocketGamer', el)
    unread.push(...odd)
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
  requireAllTiers('bd2', tiers, acceptNote)
  return pocketgamerList('bd2', html, {
    sourceUrl: SOURCE_URL,
    modes: [{ mode: 'Overall', tiers, entries }],
    min: MIN_ENTRIES
  })
}

export const bd2TierPocketgamer: Provider<TierList> = {
  id: 'bd2.tier.pocketgamer',
  game: 'bd2',
  kind: 'tier',
  label: 'PocketGamer',
  sourceUrl: SOURCE_URL,
  schema: TierListSchema,
  fetch: async (known, acceptNote) =>
    parseBd2PocketgamerTier(await fetchText(SOURCE_URL), known, acceptNote)
}
