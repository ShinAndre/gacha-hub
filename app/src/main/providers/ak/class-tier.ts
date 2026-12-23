import type { TierList } from '../../../shared/types'
import type { KnownNames } from '../known-names'
import { requireEntries } from '../page-date'
import {
  clean,
  distinctNames,
  isTier,
  MISSING_NAME,
  orderTiers,
  requireClosed,
  requireEmptyTier,
  requireNames,
  skipNotes,
  type AcceptNote
} from '../tier-label'
import { loadPage } from '../load-page'

/** Classes by their names in the game, in its order: the modes of both lists, which are compared mode by mode. */
const CLASSES = [
  'Vanguard',
  'Guard',
  'Defender',
  'Sniper',
  'Caster',
  'Medic',
  'Supporter',
  'Specialist'
] as const

export interface ClassTableOptions {
  source: 'PocketGamer' | 'Pocket Tactics'
  /** fewest operators of each class and of the whole list, about 75% of what the page had in December 2026 */
  min: Record<(typeof CLASSES)[number] | 'total', number>
  known?: KnownNames
  acceptNote?: AcceptNote
}

/** A comma, a semicolon, or a full stop that does not belong to a title ("Mr. Nothing"). */
const SEPARATOR = /[,;]|(?<!\b(?:Mr|Ms|Mrs|Miss|Dr))\.\s+/i
const BLOCKS =
  'p, div, li, ul, ol, h1, h2, h3, h4, h5, h6, section, article, blockquote, dl, dt, dd, figure, pre'

/**
 * Names of a cell, typed by hand. What is left of a name after a slip ("`k", a lone small letter; "W" is an
 * operator) stays in the list as a missing name.
 */
function namesOf(cell: string): string[] {
  return cell
    .split(SEPARATOR)
    .map(clean)
    .filter((name) => name && !/^[-–—]$/.test(name))
    .map((name) => (/^[^\p{L}\p{N}]*[a-z]?$/u.test(name) ? MISSING_NAME : name))
}

/**
 * Modes of a page with one table "Tier | names" under the heading of each class ("Casters tier list",
 * "Arknights caster tier list"). Throws, so that the old cache is kept, when operators cannot be placed (a table
 * without a class, see skipNotes for a row without a tier), when the page is cut off and when a class is missing or
 * clearly shortened.
 */
export function readClassTables(
  html: string,
  { source, min, known, acceptNote }: ClassTableOptions
): TierList['modes'] {
  // Only the part with the tables: the rest of these pages is many times larger and reading it holds up the window.
  // A table without an end stays in it, for requireClosed.
  const lower = html.toLowerCase()
  const end = lower.lastIndexOf('</table>') + 8
  const part = html.slice(
    Math.max(0, html.search(/<h1[\s>]/i)),
    lower.includes('<table', end) ? undefined : end
  )
  const $ = loadPage(part, { sourceCodeLocationInfo: true })
  const cellText = (cell: Parameters<typeof $>[0]): string => {
    const copy = $(cell).clone()
    copy.find('br, hr').replaceWith(';')
    copy.find(BLOCKS).before(';').after(';')
    return clean(copy.text())
  }
  const modes = CLASSES.map((mode): TierList['modes'][number] => ({ mode, tiers: [], entries: [] }))
  let current: TierList['modes'][number] | undefined
  let heading = ''
  const unread = new Map<string, string[][]>(CLASSES.map((c) => [c, []]))
  for (const el of $('h2, h3, table').toArray()) {
    if (el.tagName !== 'table') {
      heading = clean($(el).text())
      const name = /([a-z]+?)s? tier list$/i.exec(heading)?.[1].toLowerCase()
      current = modes.find((m) => m.mode.toLowerCase() === name)
      continue
    }
    const [head, ...rows] = $(el).find('tr').toArray()
    const header = $(head)
      .children()
      .toArray()
      .map((c) => clean($(c).text()))
    if (!/^Tier\|(Operator|Character)s?$/.test(header.join('|'))) continue
    if (!current)
      throw new Error(`${source}: tier table without a class, under "${heading}" (layout changed?)`)
    requireClosed(source, el)
    for (const row of rows) {
      const [first, second, ...rest] = $(row).children().toArray()
      const tier = first ? clean($(first).text()) : ''
      const cell = second ? cellText(second) : ''
      const more = rest.map(cellText)
      unread.get(current.mode)!.push(isTier(tier) ? more : [tier, cell, ...more])
      if (!isTier(tier)) continue
      const names = namesOf(cell)
      if (names.length === 0)
        requireEmptyTier(`${source}, ${current.mode}`, tier, cell.replace(/[,;]/g, ''))
      for (const sourceName of names) {
        if (!current.tiers.includes(tier)) current.tiers.push(tier)
        current.entries.push({ characterId: null, sourceName, tier })
      }
    }
  }
  requireNames(source, modes)
  const entries = modes.flatMap((m) => m.entries)
  for (const [mode, rows] of unread)
    skipNotes(`${source}, ${mode}`, rows, entries, known, acceptNote)
  const counts = modes.map((m) => distinctNames(m.entries))
  for (const [i, mode] of CLASSES.entries())
    requireEntries(`${source}, ${mode}`, counts[i], min[mode])
  requireEntries(
    source,
    counts.reduce((a, b) => a + b),
    min.total
  )
  return orderTiers('ak', source, modes)
}
