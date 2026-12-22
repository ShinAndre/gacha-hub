import * as cheerio from 'cheerio'
import { fetchText } from '../../http'
import { TierListSchema } from '../../../shared/schemas'
import type { TierEntry, TierList } from '../../../shared/types'
import { readPageDate, requireEntries } from '../page-date'
import { requireTier } from '../tier-label'
import type { Provider } from '../types'

const SOURCE_URL = 'https://www.pockettactics.com/zenless-zone-zero/tier-list'
const MIN_ENTRIES = 47

const clean = (s: string): string => s.replace(/\s+/g, ' ').trim()

/**
 * Pocket Tactics ZZZ tier list page -> TierList: the table "Rank | Character", names separated by commas.
 * The page does not say which game version it is about. Throws with fewer than 47 names or without a readable tier, so the old cache is kept.
 */
export function parseZzzPocketTacticsTier(html: string): TierList {
  const $ = cheerio.load(html)
  const cellsOf = (row: Parameters<typeof $>[0]): string[] =>
    $(row)
      .children()
      .toArray()
      .map((c) => clean($(c).text()))
  const table = $('table')
    .toArray()
    .find((t) => /^Rank\|Characters?$/.test(cellsOf($(t).find('tr').first()).join('|')))
  const tiers: string[] = []
  const entries: TierEntry[] = []
  for (const row of table ? $(table).find('tr').toArray().slice(1) : []) {
    const [label = '', list = ''] = cellsOf(row)
    const names = list.split(',').map(clean).filter((n) => n && n !== '-')
    if (names.length === 0) continue
    const tier = requireTier('Pocket Tactics', label)
    if (!tiers.includes(tier)) tiers.push(tier)
    entries.push(...names.map((sourceName) => ({ characterId: null, sourceName, tier })))
  }
  requireEntries('Pocket Tactics', entries.length, MIN_ENTRIES)
  const sourceUpdated = readPageDate(html)
  return {
    source: 'Pocket Tactics',
    sourceUrl: SOURCE_URL,
    modes: [{ mode: 'Overall', tiers, entries }],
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
  fetch: async () => parseZzzPocketTacticsTier(await fetchText(SOURCE_URL))
}
