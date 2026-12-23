import { fetchText } from '../../http'
import { TierListSchema } from '../../../shared/schemas'
import type { TierList } from '../../../shared/types'
import { readGame8Tables, type Game8Table } from '../game8-tier'
import { readPageDate, requireEntries } from '../page-date'
import type { KnownNames } from '../known-names'
import { distinctNames, orderTiers, type AcceptNote } from '../tier-label'
import type { Provider } from '../types'
import { loadPage } from '../load-page'

const SOURCE_URL = 'https://game8.co/games/Zenless-Zone-Zero/archives/435685'
/** About three quarters of what each table has: the lists only shrink when the page changes. */
const MIN_ENTRIES: Record<string, number> = { Overall: 48, DPS: 28, Stun: 10, Supporter: 13 }

const table = (header: RegExp, mode: string): Game8Table => ({
  header,
  mode,
  nameFromAlt: (alt) => alt
})
const TABLES = [
  table(/^Tier Agents$/, 'Overall'),
  table(/^Tier DPS Agents$/, 'DPS'),
  table(/^Tier Stun Agents$/, 'Stun'),
  table(/^Tier Supporter Agents$/, 'Supporter')
]

/** Game8 ZZZ tier list page -> TierList. Throws when a table has lost many agents, so the old cache is kept. */
export function parseZzzGame8Tier(
  html: string,
  known?: KnownNames,
  acceptNote?: AcceptNote
): TierList {
  const modes = orderTiers('zzz', 'Game8', readGame8Tables(html, TABLES, known, acceptNote))
  for (const m of modes)
    requireEntries(`Game8 (${m.mode})`, distinctNames(m.entries), MIN_ENTRIES[m.mode])
  const $ = loadPage(html)
  const sourceUpdated = readPageDate(html)
  const version =
    /^\s*(\d+\.\d+)\b/.exec($('title').first().text())?.[1] ??
    /Version (\d+\.\d+)/.exec($('h2').text())?.[1]
  return {
    source: 'Game8',
    sourceUrl: SOURCE_URL,
    modes,
    ...(sourceUpdated ? { sourceUpdated } : {}),
    ...(version ? { version } : {})
  }
}

export const zzzTierGame8: Provider<TierList> = {
  id: 'zzz.tier.game8',
  game: 'zzz',
  kind: 'tier',
  label: 'Game8',
  sourceUrl: SOURCE_URL,
  schema: TierListSchema,
  fetch: async (known, acceptNote) =>
    parseZzzGame8Tier(await fetchText(SOURCE_URL), known, acceptNote)
}
