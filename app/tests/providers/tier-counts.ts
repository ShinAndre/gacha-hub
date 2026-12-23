import type { TierList } from '../../src/shared/types'

/** Entries per tier of a mode. */
export function tierCounts(mode: TierList['modes'][number]): Record<string, number> {
  return Object.fromEntries(
    mode.tiers.map((t) => [t, mode.entries.filter((e) => e.tier === t).length])
  )
}
