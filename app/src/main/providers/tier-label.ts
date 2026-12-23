import type { CheerioAPI } from 'cheerio'
import type { Element } from 'domhandler'
import { normalizeName } from '../../shared/names'
import { tierOrdinal } from '../../shared/tiers'
import type { GameId, TierEntry, TierList } from '../../shared/types'
import { charactersIn, type KnownNames } from './known-names'

/** "SS", "S+", "A-", "T0", "T1+", "T0.5" */
const TIER_LABEL = /^(?:S{1,3}|[A-F])[+-]?$|^T\d(?:\.\d)?\+?$/

/** One space between words; characters without width are removed. */
export const clean = (s: string | undefined): string =>
  (s ?? '')
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim()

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

/** The same for every spelling of a name; names in other scripts stay as they are. */
const keyOf = (name: string): string => normalizeName(name) || name

/** Characters with a name, each counted once: what the minimum of a list is about. */
export const distinctNames = (entries: TierEntry[]): number =>
  new Set(entries.filter((e) => e.sourceName !== MISSING_NAME).map((e) => keyOf(e.sourceName))).size

/**
 * For a tier without characters: a dash says so, a blank cell or other text means that they could not be read.
 */
export function requireEmptyTier(source: string, tier: string, cell: string): void {
  if (/^[-–—]+$/.test(cell.replace(/\s/g, ''))) return
  const what = cell.trim() ? 'text instead of characters' : 'a blank cell'
  throw new Error(`${source}: tier "${tier}" has ${what} (layout changed?)`)
}

/**
 * Throws when the end tag of an element with tiers (a table, a section) is missing: the page was cut off. Needs a
 * page loaded with `sourceCodeLocationInfo`.
 */
export function requireClosed(source: string, element: Element): void {
  if (!element.sourceCodeLocation?.endTag) throw new Error(`${source}: the tier list is not closed (page cut off?)`)
}

/**
 * Tiers of every mode from the best to the worst on the scale of the source. A mode with a tier that is not on the
 * scale keeps the order of the page, and that tier is logged: the scale needs it.
 */
export function orderTiers(game: GameId, source: string, modes: TierList['modes']): TierList['modes'] {
  return modes.map((m) => {
    const level = new Map(m.tiers.map((tier) => [tier, tierOrdinal(game, source, tier)]))
    const unknown = m.tiers.filter((tier) => level.get(tier) === null)
    if (unknown.length > 0) {
      const names = unknown.map((tier) => `"${tier}"`).join(', ')
      console.warn(`${source}, ${m.mode}: tier ${names} is not on the scale of ${game}, the order of the page is kept`)
      return m
    }
    return { ...m, tiers: [...m.tiers].sort((a, b) => level.get(b)! - level.get(a)!) }
  })
}

/** The new list is readable but looks incomplete. Refused only for a while (see refusals.ts), unlike other failures. */
export class RefusedError extends Error {}

/** Whether a note that names a character without a tier may be skipped. */
export type AcceptNote = (note: string) => boolean

const itemsOf = (text: string): string[] =>
  text
    .split(/[,;]/)
    .map(clean)
    .filter((n) => /[\p{L}\p{N}]/u.test(n))

/**
 * Logs the rows, as their cells, that are no part of the list, but throws when one names a character that no entry
 * has: that character would be lost. `acceptNote` can let such a row through, so that a lasting note cannot block a
 * source for ever. Without the roster nothing tells a name from other text, so two or more items separated by commas
 * always throw.
 */
export function skipNotes(
  source: string,
  rows: string[][],
  entries: TierEntry[],
  known?: KnownNames,
  acceptNote: AcceptNote = () => false
): void {
  const rated = new Set(entries.map((e) => known?.get(normalizeName(e.sourceName))))
  for (const row of rows) {
    const cells = row.map(clean).filter(Boolean)
    if (cells.length === 0) continue
    const note = cells.join(' | ')
    const lost = cells.some((text) =>
      known ? [...charactersIn(text, known)].some((id) => !rated.has(id)) : itemsOf(text).length > 1
    )
    if (lost && !(known && acceptNote(note.toLowerCase())))
      throw new RefusedError(`${source}: unreadable tier label or column at "${note.slice(0, 60)}" (layout changed?)`)
    console.warn(`${source}: "${note.slice(0, 60)}" skipped${lost ? ', characters may be missing' : ' as a note'}`)
  }
}

/**
 * Tier rows whose characters are text, as their cells: label, then names separated by commas. A name listed again
 * keeps its first tier. What is anywhere else (a row whose label is no tier, a row of one cell, a third column) goes
 * to skipNotes.
 */
export function readTextRows(
  source: string,
  rows: string[][],
  known?: KnownNames,
  acceptNote?: AcceptNote
): Pick<TierList['modes'][number], 'tiers' | 'entries'> {
  const tiers: string[] = []
  const entries: TierEntry[] = []
  const seen = new Set<string>()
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
    for (const sourceName of names) {
      const key = keyOf(sourceName)
      if (seen.has(key)) continue
      seen.add(key)
      if (!tiers.includes(label)) tiers.push(label)
      entries.push({ characterId: null, sourceName, tier: label })
    }
  }
  skipNotes(source, unread, entries, known, acceptNote)
  return { tiers, entries }
}

/**
 * The first table with this header (its cells joined by "|") and with names, read by readTextRows. Empty without one.
 */
export function readTextTable(
  source: string,
  $: CheerioAPI,
  header: RegExp,
  known?: KnownNames,
  acceptNote?: AcceptNote
): ReturnType<typeof readTextRows> {
  for (const table of $('table').toArray()) {
    const [head = [], ...rows] = $(table)
      .find('tr')
      .toArray()
      .map((row) => $(row).children().toArray().map((c) => clean($(c).text())))
    if (!header.test(head.join('|')) || !rows.some(([, names]) => names)) continue
    requireClosed(source, table)
    return readTextRows(source, rows, known, acceptNote)
  }
  return { tiers: [], entries: [] }
}
