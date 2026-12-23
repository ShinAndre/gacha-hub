import { fetchText } from '../../http'
import { TierListSchema } from '../../../shared/schemas'
import type { TierList } from '../../../shared/types'
import { readGame8Tables, type Game8Table } from '../game8-tier'
import { readPageDate, requireEntries } from '../page-date'
import { distinctNames, orderTiers, prepareGame8Page } from '../strict-list'
import type { Provider } from '../types'

const SOURCE_URL = 'https://game8.co/games/Silver-Palace/archives/649878'
/** About three quarters of what each table had in December 2026. */
const MIN_ENTRIES: Record<string, number> = { Overall: 15, DPS: 7, Supports: 8 }

const table = (header: RegExp, mode: string): Game8Table => ({
  header,
  mode,
  nameFromAlt: (alt) => alt.replace(/\s*Icon$/i, '')
})
const TABLES = [
  table(/^Best Characters$/, 'Overall'),
  table(/^Best DPS$/, 'DPS'),
  table(/^Best Supports$/, 'Supports')
]

/** Game8 Silver Palace tier list page -> TierList. The page does not say which game version it is about. */
export function parseSpGame8Tier(html: string): TierList {
  const modes = orderTiers('sp', 'Game8', readGame8Tables(prepareGame8Page(html, TABLES), TABLES))
  for (const m of modes) requireEntries(`Game8 (${m.mode})`, distinctNames(m.entries), MIN_ENTRIES[m.mode])
  const sourceUpdated = readPageDate(html)
  return { source: 'Game8', sourceUrl: SOURCE_URL, modes, ...(sourceUpdated ? { sourceUpdated } : {}) }
}

export const spTierGame8: Provider<TierList> = {
  id: 'sp.tier.game8',
  game: 'sp',
  kind: 'tier',
  label: 'Game8',
  sourceUrl: SOURCE_URL,
  schema: TierListSchema,
  fetch: async () => parseSpGame8Tier(await fetchText(SOURCE_URL))
}
