import { fetchText } from '../../http'
import { TierListSchema } from '../../../shared/schemas'
import type { TierList } from '../../../shared/types'
import type { KnownNames } from '../known-names'
import { requireWholePage } from '../page-date'
import { pocketgamerFacts } from '../pocketgamer'
import type { AcceptNote } from '../tier-label'
import type { Provider } from '../types'
import { readClassTables } from './class-tier'

const SOURCE_URL = 'https://www.pocketgamer.com/arknights/tier-list/'

// The page had 41, 69, 39, 47, 44, 28, 35 and 39 readable names, 342 in all.
const MIN = {
  Vanguard: 30,
  Guard: 51,
  Defender: 29,
  Sniper: 35,
  Caster: 33,
  Medic: 21,
  Supporter: 26,
  Specialist: 29,
  total: 256
}

/** PocketGamer Arknights tier list page -> TierList, one mode per class; the page has no overall list. */
export function parseAkPocketgamerTier(
  html: string,
  known?: KnownNames,
  acceptNote?: AcceptNote
): TierList {
  const modes = readClassTables(html, { source: 'PocketGamer', min: MIN, known, acceptNote })
  requireWholePage('PocketGamer', html)
  return { source: 'PocketGamer', sourceUrl: SOURCE_URL, modes, ...pocketgamerFacts(html) }
}

export const akTierPocketgamer: Provider<TierList> = {
  id: 'ak.tier.pocketgamer',
  game: 'ak',
  kind: 'tier',
  label: 'PocketGamer',
  sourceUrl: SOURCE_URL,
  schema: TierListSchema,
  fetch: async (known, acceptNote) =>
    parseAkPocketgamerTier(await fetchText(SOURCE_URL), known, acceptNote)
}
