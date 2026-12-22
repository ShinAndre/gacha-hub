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
