import { fetchText } from '../../http'
import { TierListSchema } from '../../../shared/schemas'
import type { TierList } from '../../../shared/types'
import { readGame8Tables } from '../game8-tier'
import type { Provider } from '../types'
import { readPageDate, requireEntries } from '../page-date'
import type { KnownNames } from '../known-names'
import { distinctNames, orderTiers, type AcceptNote } from '../tier-label'
import { loadPage } from '../load-page'

const SOURCE_URL = 'https://game8.co/games/Honkai-Star-Rail/archives/409604'
const MIN_ENTRIES = 70

/** Game8 HSR tier list page -> TierList. Throws with fewer than 70 characters, so the old cache is kept. */
export function parseGame8Tier(
  html: string,
  known?: KnownNames,
  acceptNote?: AcceptNote
): TierList {
  const modes = orderTiers(
    'hsr',
    'Game8',
    readGame8Tables(
      html,
      [
        {
          header: /^Tier Characters$/,
          mode: 'Overall',
          nameFromAlt: (alt) => alt.replace(/^Star Rail\s*-\s*/i, '')
        }
      ],
      known,
      acceptNote
    )
  )
  requireEntries('Game8', distinctNames(modes[0].entries), MIN_ENTRIES)
  const $ = loadPage(html)
  const out: TierList = { source: 'Game8', sourceUrl: SOURCE_URL, modes }
  const sourceUpdated = readPageDate(html)
  if (sourceUpdated) out.sourceUpdated = sourceUpdated
  const version =
    /^\s*(\d+\.\d+)\b/.exec($('title').first().text())?.[1] ??
    /Version (\d+\.\d+)/.exec($('h2').text())?.[1]
  if (version) out.version = version
  return out
}

export const hsrTierGame8: Provider<TierList> = {
  id: 'hsr.tier.game8',
  game: 'hsr',
  kind: 'tier',
  label: 'Game8',
  sourceUrl: SOURCE_URL,
  schema: TierListSchema,
  fetch: async (known, acceptNote) => parseGame8Tier(await fetchText(SOURCE_URL), known, acceptNote)
}
