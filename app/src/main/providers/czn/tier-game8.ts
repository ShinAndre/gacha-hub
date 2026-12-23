import { fetchText } from '../../http'
import { TierListSchema } from '../../../shared/schemas'
import type { TierList } from '../../../shared/types'
import { readGame8Tables, type Game8Table } from '../game8-tier'
import type { KnownNames } from '../known-names'
import { readPageDate, requireEntries } from '../page-date'
import { distinctNames, orderTiers, type AcceptNote } from '../tier-label'
import type { Provider } from '../types'

const SOURCE_URL = 'https://game8.co/games/Chaos-Zero-Nightmare/archives/558441'
/** About three quarters of what each table had in December 2026. */
const MIN_ENTRIES: Record<string, number> = { Overall: 31 }

const table = (header: RegExp, mode: string): Game8Table => ({
  header,
  mode,
  nameFromAlt: (alt) => alt.replace(/\s*Icon$/i, '')
})
const TABLES = [table(/^Rank Overall Tier List$/, 'Overall')]

/** Game8 Chaos Zero Nightmare tier list page -> TierList. The page does not say which game version it is about. */
export function parseCznGame8Tier(
  html: string,
  known?: KnownNames,
  acceptNote?: AcceptNote
): TierList {
  const modes = orderTiers('czn', 'Game8', readGame8Tables(html, TABLES, known, acceptNote))
  for (const m of modes)
    requireEntries(`Game8 (${m.mode})`, distinctNames(m.entries), MIN_ENTRIES[m.mode])
  const sourceUpdated = readPageDate(html)
  return {
    source: 'Game8',
    sourceUrl: SOURCE_URL,
    modes,
    ...(sourceUpdated ? { sourceUpdated } : {})
  }
}

export const cznTierGame8: Provider<TierList> = {
  id: 'czn.tier.game8',
  game: 'czn',
  kind: 'tier',
  label: 'Game8',
  sourceUrl: SOURCE_URL,
  schema: TierListSchema,
  fetch: async (known, acceptNote) =>
    parseCznGame8Tier(await fetchText(SOURCE_URL), known, acceptNote)
}
