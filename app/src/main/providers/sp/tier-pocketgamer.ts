import { fetchText } from '../../http'
import { TierListSchema } from '../../../shared/schemas'
import type { TierList } from '../../../shared/types'
import type { KnownNames } from '../known-names'
import { pocketgamerList } from '../pocketgamer'
import { readTextTable, type AcceptNote } from '../tier-label'
import type { Provider } from '../types'
import { loadPage } from '../load-page'

const SOURCE_URL = 'https://www.pocketgamer.com/silver-palace/tier-list/'
const MIN_ENTRIES = 15

/**
 * PocketGamer Silver Palace tier list page -> TierList: the table "Tier | Name", names separated by commas.
 * Throws with fewer than 15 names, when a tier is blank or when one cannot be read (see readTextRows), so the old
 * cache is kept.
 */
export function parseSpPocketgamerTier(
  html: string,
  known?: KnownNames,
  acceptNote?: AcceptNote
): TierList {
  const overall = readTextTable(
    'PocketGamer',
    loadPage(html, { sourceCodeLocationInfo: true }),
    /^Tier\|(Name|Character)s?$/,
    known,
    acceptNote
  )
  return pocketgamerList('sp', html, {
    sourceUrl: SOURCE_URL,
    modes: [{ mode: 'Overall', ...overall }],
    min: MIN_ENTRIES
  })
}

export const spTierPocketgamer: Provider<TierList> = {
  id: 'sp.tier.pocketgamer',
  game: 'sp',
  kind: 'tier',
  label: 'PocketGamer',
  sourceUrl: SOURCE_URL,
  schema: TierListSchema,
  fetch: async (known, acceptNote) =>
    parseSpPocketgamerTier(await fetchText(SOURCE_URL), known, acceptNote)
}
