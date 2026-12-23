import { fetchText } from '../../http'
import { TierListSchema } from '../../../shared/schemas'
import type { TierList } from '../../../shared/types'
import { readPageDate, requireEntries } from '../page-date'
import type { KnownNames } from '../known-names'
import { distinctNames, orderTiers, readTextTable, type AcceptNote } from '../tier-label'
import type { Provider } from '../types'
import { loadPage } from '../load-page'

const SOURCE_URL = 'https://www.pockettactics.com/zenless-zone-zero/tier-list'
const MIN_ENTRIES = 47

/**
 * Pocket Tactics ZZZ tier list page -> TierList: the table "Rank | Character", names separated by commas.
 * The page does not say which game version it is about. Throws with fewer than 47 names or when a tier
 * cannot be read (see readTextRows), so the old cache is kept.
 */
export function parseZzzPocketTacticsTier(
  html: string,
  known?: KnownNames,
  acceptNote?: AcceptNote
): TierList {
  const $ = loadPage(html, { sourceCodeLocationInfo: true })
  const overall = {
    mode: 'Overall',
    ...readTextTable('Pocket Tactics', $, /^Rank\|Characters?$/, known, acceptNote)
  }
  requireEntries('Pocket Tactics', distinctNames(overall.entries), MIN_ENTRIES)
  const sourceUpdated = readPageDate(html)
  return {
    source: 'Pocket Tactics',
    sourceUrl: SOURCE_URL,
    modes: orderTiers('zzz', 'Pocket Tactics', [overall]),
    ...(sourceUpdated ? { sourceUpdated } : {})
  }
}

export const zzzTierPocketTactics: Provider<TierList> = {
  id: 'zzz.tier.pockettactics',
  game: 'zzz',
  kind: 'tier',
  label: 'Pocket Tactics',
  sourceUrl: SOURCE_URL,
  schema: TierListSchema,
  fetch: async (known, acceptNote) =>
    parseZzzPocketTacticsTier(await fetchText(SOURCE_URL), known, acceptNote)
}
