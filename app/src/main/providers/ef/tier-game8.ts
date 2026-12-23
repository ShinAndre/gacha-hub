import { fetchText } from '../../http'
import { TierListSchema } from '../../../shared/schemas'
import type { TierList } from '../../../shared/types'
import { readGame8Tables } from '../game8-tier'
import { readPageDate, requireEntries } from '../page-date'
import type { KnownNames } from '../known-names'
import { distinctNames, orderTiers, type AcceptNote } from '../tier-label'
import type { Provider } from '../types'
import { loadPage } from '../load-page'

const SOURCE_URL = 'https://game8.co/games/Arknights-Endfield/archives/530563'
const MIN_ENTRIES = 27

/** Game8 Endfield tier list page -> TierList. Throws with fewer than 27 operators, so the old cache is kept. */
export function parseEfGame8Tier(
  html: string,
  known?: KnownNames,
  acceptNote?: AcceptNote
): TierList {
  const modes = orderTiers(
    'ef',
    'Game8',
    readGame8Tables(
      html,
      [
        {
          header: /^Tier Characters$/,
          mode: 'Overall',
          nameFromAlt: (alt) => alt.replace(/^Arknights:? Endfield\s*-\s*/i, '')
        }
      ],
      known,
      acceptNote
    )
  )
  requireEntries('Game8', distinctNames(modes[0].entries), MIN_ENTRIES)
  const sourceUpdated = readPageDate(html)
  const version = /Tier List for (\d+\.\d+)/i.exec(loadPage(html)('h2').text())?.[1]
  return {
    source: 'Game8',
    sourceUrl: SOURCE_URL,
    modes,
    ...(sourceUpdated ? { sourceUpdated } : {}),
    ...(version ? { version } : {})
  }
}

export const efTierGame8: Provider<TierList> = {
  id: 'ef.tier.game8',
  game: 'ef',
  kind: 'tier',
  label: 'Game8',
  sourceUrl: SOURCE_URL,
  schema: TierListSchema,
  fetch: async (known, acceptNote) =>
    parseEfGame8Tier(await fetchText(SOURCE_URL), known, acceptNote)
}
