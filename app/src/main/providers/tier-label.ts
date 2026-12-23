import { normalizeName } from '../../shared/names'
import { tierOrdinal } from '../../shared/tiers'
import type { GameId, TierEntry, TierList } from '../../shared/types'
import { charactersIn, type KnownNames } from './known-names'

/** "SS", "S+", "A-", "T0", "T1+", "T0.5" */
const TIER_LABEL = /^(?:S{1,3}|[A-F])[+-]?$|^T\d(?:\.\d)?\+?$/

export const isTier = (label: string): boolean => TIER_LABEL.test(label)

/**
 * Tier of a row that has characters. Throws when it is not one: the row would be lost or end up under a wrong tier,
 * and the saved list is better than that.
 */
export function requireTier(source: string, label: string): string {
  if (!isTier(label)) throw new Error(`${source}: unreadable tier label "${label.slice(0, 40)}" (layout changed?)`)
  return label
}

/** Stands for a character whose name the page does not give: the app shows it, without a character, in its tier. */
export const MISSING_NAME = 'Name missing at the source'
const MAX_MISSING = 2

/** Logs the characters without a name of a whole list; more than two are no slip of the page but a changed layout. */
export function requireNames(source: string, modes: TierList['modes']): void {
  const missing = modes.flatMap((m) => m.entries).filter((e) => e.sourceName === MISSING_NAME).length
  if (missing > MAX_MISSING) throw new Error(`${source}: ${missing} characters without a name (layout changed?)`)
  if (missing > 0) console.warn(`${source}: ${missing} characters without a name in the tier list`)
}

/** Characters with a name, each counted once: what the minimum of a list is about. */
export const distinctNames = (entries: TierEntry[]): number =>
  new Set(entries.filter((e) => e.sourceName !== MISSING_NAME).map((e) => normalizeName(e.sourceName))).size

/**
 * For a tier without characters: a dash says so, a blank cell or other text means that they could not be read.
 */
export function requireEmptyTier(source: string, tier: string, cell: string): void {
  if (/^[-–—]+$/.test(cell.replace(/\s/g, ''))) return
  const what = cell.trim() ? 'text instead of characters' : 'a blank cell'
  throw new Error(`${source}: tier "${tier}" has ${what} (layout changed?)`)
}

/** Throws when a table of the page is not closed: the page was cut off, or its rows are not where they seem. */
export function requireWholeTables(source: string, html: string): void {
  const page = html.replace(/<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>/gi, '')
  const [open, closed] = [/<table[\s>]/gi, /<\/table\s*>/gi].map((tag) => page.match(tag)?.length ?? 0)
  if (open !== closed) throw new Error(`${source}: ${open} tables opened, ${closed} closed (page cut off?)`)
}

/** Tiers of every mode from the best to the worst on the scale of the source; unknown ones last. */
export function orderTiers(game: GameId, source: string, modes: TierList['modes']): TierList['modes'] {
  const level = (tier: string): number => tierOrdinal(game, source, tier) ?? -1
  return modes.map((m) => ({ ...m, tiers: [...m.tiers].sort((a, b) => level(b) - level(a)) }))
}

const itemsOf = (text: string): string[] =>
  text
    .split(',')
    .map((n) => n.replace(/\s+/g, ' ').trim())
    .filter((n) => normalizeName(n))

/**
 * Tier rows whose characters are text, as their cells: label, then names separated by commas. A name listed again
 * keeps its first tier. What is anywhere else (a row whose label is no tier, a row of one cell, a third column) is
 * skipped and logged, but throws when it names a character that no tier has: that character would be lost.
 * Without the roster nothing tells a name from other text, so two or more items separated by commas throw.
 * `lenient` only logs a row that names an unrated known character, so that a lasting note cannot block a source for
 * ever; without the roster it changes nothing.
 */
export function readTextRows(
  source: string,
  rows: string[][],
  known?: KnownNames,
  lenient = false
): Pick<TierList['modes'][number], 'tiers' | 'entries'> {
  const tiers: string[] = []
  const entries: TierEntry[] = []
  const seen = new Set<string>()
  const rated = new Set<string>()
  const unread: string[][] = []
  for (const row of rows) {
    const [label = '', text = '', ...rest] = row
    if (!isTier(label)) {
      unread.push(row)
      continue
    }
    unread.push(rest)
    const names = itemsOf(text)
    if (names.length === 0) requireEmptyTier(source, label, text)
    if (known) for (const id of charactersIn(text, known)) rated.add(id)
    for (const sourceName of names) {
      const key = normalizeName(sourceName)
      if (seen.has(key)) continue
      seen.add(key)
      if (!tiers.includes(label)) tiers.push(label)
      entries.push({ characterId: null, sourceName, tier: label })
    }
  }
  for (const cells of unread.map((c) => c.filter((text) => text.trim()))) {
    if (cells.length === 0) continue
    const what = `"${cells.join(' | ').slice(0, 60)}"`
    const lost = cells.some((text) =>
      known ? [...charactersIn(text, known)].some((id) => !rated.has(id)) : itemsOf(text).length > 1
    )
    if (lost && !(known && lenient)) throw new Error(`${source}: unreadable tier label or column at ${what} (layout changed?)`)
    console.warn(`${source}: ${what} in the tier list skipped${lost ? ', characters may be missing' : ' as a note'}`)
  }
  return { tiers, entries }
}
