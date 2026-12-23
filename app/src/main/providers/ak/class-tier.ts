import * as cheerio from 'cheerio'
import { GAME_DATA } from '../../../shared/game-data'
import { normalizeName } from '../../../shared/names'
import type { TierList } from '../../../shared/types'
import { requireEntries } from '../page-date'

/** Classes by their names in the game, in its order: the modes of both lists, which are compared mode by mode. */
const CLASSES = ['Vanguard', 'Guard', 'Defender', 'Sniper', 'Caster', 'Medic', 'Supporter', 'Specialist'] as const

export interface ClassTableOptions {
  source: 'PocketGamer' | 'Pocket Tactics'
  /** fewest operators of each class and of the whole list, about 75% of what the page had in December 2026 */
  min: Record<(typeof CLASSES)[number] | 'total', number>
}

/** Stands for an operator whose name cannot be read; same text as in the other tier lists. */
export const MISSING_NAME = 'Name missing at the source'
/** More are no slip of the page but a changed layout. */
const MAX_MISSING = 2

/** One space between words; characters without width are removed. */
export const clean = (s: string): string =>
  s
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim()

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
 * "Arknights caster tier list"). Throws, so that the old cache is kept, when operators cannot be placed (a row
 * without a known tier, a table without a class), when the page is cut off and when a class is missing or clearly
 * shortened.
 */
export function readClassTables(html: string, { source, min }: ClassTableOptions): TierList['modes'] {
  if (html.match(/<table[\s>]/gi)?.length !== html.match(/<\/table>/gi)?.length)
    throw new Error(`${source}: the page is cut off inside a table`)
  const known = GAME_DATA.ak.scales[source]
  // Only the part with the tables: the rest of these pages is many times larger and reading it holds up the window.
  const $ = cheerio.load(html.slice(Math.max(0, html.search(/<h1[\s>]/i)), html.toLowerCase().lastIndexOf('</table>') + 8))
  const cellText = (cell: Parameters<typeof $>[0]): string => {
    const copy = $(cell).clone()
    copy.find('br, hr').replaceWith(';')
    copy.find(BLOCKS).before(';').after(';')
    return clean(copy.text())
  }
  const modes = CLASSES.map((mode): TierList['modes'][number] => ({ mode, tiers: [], entries: [] }))
  let current: TierList['modes'][number] | undefined
  let heading = ''
  for (const el of $('h2, h3, table').toArray()) {
    if (el.tagName !== 'table') {
      heading = clean($(el).text())
      const name = /([a-z]+?)s? tier list$/i.exec(heading)?.[1].toLowerCase()
      current = modes.find((m) => m.mode.toLowerCase() === name)
      continue
    }
    const [head, ...rows] = $(el).find('tr').toArray()
    const header = $(head).children().toArray().map((c) => clean($(c).text()))
    if (!/^Tier\|(Operator|Character)s?$/.test(header.join('|'))) continue
    if (!current) throw new Error(`${source}: tier table without a class, under "${heading}" (layout changed?)`)
    for (const row of rows) {
      const [first, second, ...rest] = $(row).children().toArray()
      const tier = first ? clean($(first).text()) : ''
      const cell = second ? cellText(second) : ''
      const more = rest.some((c) => clean($(c).text()))
      if (!tier && !cell && !more) continue
      if (!Object.hasOwn(known, tier) || more)
        throw new Error(`${source}, ${current.mode}: row "${tier.slice(0, 40)}" is not a known tier (layout changed?)`)
      if (!cell.replace(/[,;\s]/g, ''))
        throw new Error(`${source}, ${current.mode}: tier "${tier}" has no operators (layout changed?)`)
      for (const sourceName of namesOf(cell)) {
        if (!current.tiers.includes(tier)) current.tiers.push(tier)
        current.entries.push({ characterId: null, sourceName, tier })
      }
    }
  }
  let total = 0
  let missing = 0
  for (const [i, m] of modes.entries()) {
    m.tiers.sort((a, b) => known[b] - known[a])
    const names = m.entries.map((e) => e.sourceName).filter((n) => n !== MISSING_NAME)
    const count = new Set(names.map((n) => normalizeName(n) || n)).size
    requireEntries(`${source}, ${m.mode}`, count, min[CLASSES[i]])
    total += count
    missing += m.entries.length - names.length
  }
  if (missing > MAX_MISSING) throw new Error(`${source}: ${missing} operators without a name (layout changed?)`)
  requireEntries(source, total, min.total)
  return modes
}
