import { normalizeName } from '../../shared/names'
import type { TierEntry, TierList } from '../../shared/types'

/** "SS", "S+", "A-", "T0", "T1+", "T0.5" */
const TIER_LABEL = /^(?:S{1,3}|[A-F])[+-]?$|^T\d(?:\.\d)?\+?$/

/**
 * Tier of a row that has characters. Throws when it is not one: the row would be lost or end up under a wrong tier,
 * and the saved list is better than that.
 */
export function requireTier(source: string, label: string): string {
  if (!TIER_LABEL.test(label)) throw new Error(`${source}: unreadable tier label "${label.slice(0, 40)}" (layout changed?)`)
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

/** "Dan Heng", "March 7th", "Topaz & Numby": no word in lower case, apart from the small ones of a name. */
const looksLikeName = (s: string): boolean =>
  s.split(' ').every((w, i) => !/^[a-z]/.test(w) || (i > 0 && /^(of|the|and|de|der|von)$/.test(w)))

/**
 * Tier rows whose characters are text: [label, names separated by commas]. A name listed again keeps its first tier.
 * A row whose label is no tier is a note when leaving it out loses nothing: it is skipped and logged. When more of its
 * items are names found in no other row than are plain text, it is a tier the app cannot read, and this throws.
 */
export function readTextRows(source: string, rows: [string, string][]): Pick<TierList['modes'][number], 'tiers' | 'entries'> {
  const tiers: string[] = []
  const entries: TierEntry[] = []
  const seen = new Set<string>()
  const unread: { label: string; names: string[] }[] = []
  for (const [label, text] of rows) {
    const names = text
      .split(',')
      .map((n) => n.replace(/\s+/g, ' ').trim())
      .filter((n) => normalizeName(n))
    if (!TIER_LABEL.test(label)) {
      if (names.length > 0) unread.push({ label, names })
      continue
    }
    for (const sourceName of names) {
      const key = normalizeName(sourceName)
      if (seen.has(key)) continue
      seen.add(key)
      if (!tiers.includes(label)) tiers.push(label)
      entries.push({ characterId: null, sourceName, tier: label })
    }
  }
  for (const { label, names } of unread) {
    const plain = names.filter((n) => !looksLikeName(n)).length
    const lost = names.filter((n) => looksLikeName(n) && !seen.has(normalizeName(n))).length
    if (lost > plain) requireTier(source, label)
    console.warn(`${source}: row "${label.slice(0, 40)}" of the tier list skipped as a note`)
  }
  return { tiers, entries }
}
