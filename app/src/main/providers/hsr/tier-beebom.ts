import { fetchText } from '../../http'
import { TierListSchema } from '../../../shared/schemas'
import type { TierList } from '../../../shared/types'
import type { Provider } from '../types'
import { readPageDate, requireEntries } from '../page-date'
import type { KnownNames } from '../known-names'
import { distinctNames, orderTiers, readTextTable, type AcceptNote } from '../tier-label'
import { loadPage } from '../load-page'

const SOURCE_URL = 'https://beebom.com/honkai-star-rail-character-tier-list/'
const MIN_ENTRIES = 68

/**
 * Beebom HSR tier list page -> TierList.
 * The overall table has header "Tier | Characters": one row per tier, names comma-separated.
 * See readTextRows for notes and names listed twice.
 * Throws when the layout is unrecognised, a tier cannot be read or there are < 68 entries, so the old cache is kept.
 */
export function parseBeebomTier(
  html: string,
  known?: KnownNames,
  acceptNote?: AcceptNote
): TierList {
  const $ = loadPage(html, { sourceCodeLocationInfo: true })
  const overall = {
    mode: 'Overall',
    ...readTextTable('Beebom', $, /^Tier\|Characters$/, known, acceptNote)
  }

  requireEntries('Beebom', distinctNames(overall.entries), MIN_ENTRIES)
  const out: TierList = {
    source: 'Beebom',
    sourceUrl: SOURCE_URL,
    modes: orderTiers('hsr', 'Beebom', [overall])
  }
  const sourceUpdated = readPageDate(html)
  if (sourceUpdated) out.sourceUpdated = sourceUpdated
  const version = /for HSR (\d+\.\d+)/i.exec($('h2').text())?.[1]
  if (version) out.version = version
  return out
}

export const hsrTierBeebom: Provider<TierList> = {
  id: 'hsr.tier.beebom',
  game: 'hsr',
  kind: 'tier',
  label: 'Beebom',
  sourceUrl: SOURCE_URL,
  schema: TierListSchema,
  fetch: async (known, acceptNote) =>
    parseBeebomTier(await fetchText(SOURCE_URL), known, acceptNote)
}
