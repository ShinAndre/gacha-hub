import { fetchText } from '../../http'
import { TierListSchema } from '../../../shared/schemas'
import type { TierList } from '../../../shared/types'
import type { KnownNames } from '../known-names'
import { readPageDate } from '../page-date'
import type { AcceptNote } from '../tier-label'
import type { Provider } from '../types'
import { readClassTables } from './class-tier'

const SOURCE_URL = 'https://www.pockettactics.com/arknights/tier-list'

// The page had 39, 84, 46, 58, 57, 39, 46 and 48 operators, 417 in all.
const MIN = {
  Vanguard: 29,
  Guard: 63,
  Defender: 34,
  Sniper: 43,
  Caster: 42,
  Medic: 29,
  Supporter: 34,
  Specialist: 36,
  total: 312
}

/**
 * Pocket Tactics Arknights tier list page -> TierList, one mode per class; the page has no overall list.
 * It does not say which game version it is about.
 */
export function parseAkPocketTacticsTier(
  html: string,
  known?: KnownNames,
  acceptNote?: AcceptNote
): TierList {
  const modes = readClassTables(html, { source: 'Pocket Tactics', min: MIN, known, acceptNote })
  const sourceUpdated = readPageDate(html)
  return {
    source: 'Pocket Tactics',
    sourceUrl: SOURCE_URL,
    modes,
    ...(sourceUpdated ? { sourceUpdated } : {})
  }
}

export const akTierPocketTactics: Provider<TierList> = {
  id: 'ak.tier.pockettactics',
  game: 'ak',
  kind: 'tier',
  label: 'Pocket Tactics',
  sourceUrl: SOURCE_URL,
  schema: TierListSchema,
  fetch: async (known, acceptNote) =>
    parseAkPocketTacticsTier(await fetchText(SOURCE_URL), known, acceptNote)
}
