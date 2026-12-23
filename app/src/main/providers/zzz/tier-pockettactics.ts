import * as cheerio from 'cheerio'
import { fetchText } from '../../http'
import { TierListSchema } from '../../../shared/schemas'
import type { TierList } from '../../../shared/types'
import { readPageDate, requireEntries } from '../page-date'
import type { KnownNames } from '../known-names'
import { distinctNames, orderTiers, readTextRows, requireWholeTable, type AcceptNote } from '../tier-label'
import type { Provider } from '../types'

const SOURCE_URL = 'https://www.pockettactics.com/zenless-zone-zero/tier-list'
const MIN_ENTRIES = 47

const clean = (s: string): string => s.replace(/\s+/g, ' ').trim()

/**
 * Pocket Tactics ZZZ tier list page -> TierList: the table "Rank | Character", names separated by commas.
 * The page does not say which game version it is about. Throws with fewer than 47 names or when a tier
 * cannot be read (see readTextRows), so the old cache is kept.
 */
export function parseZzzPocketTacticsTier(html: string, known?: KnownNames, acceptNote?: AcceptNote): TierList {
  const $ = cheerio.load(html, { sourceCodeLocationInfo: true })
  const cellsOf = (row: Parameters<typeof $>[0]): string[] =>
    $(row)
      .children()
      .toArray()
      .map((c) => clean($(c).text()))
  const table = $('table')
    .toArray()
    .find((t) => /^Rank\|Characters?$/.test(cellsOf($(t).find('tr').first()).join('|')))
  requireWholeTable('Pocket Tactics', table)
  const rows = table ? $(table).find('tr').toArray().slice(1).map(cellsOf) : []
  const overall = { mode: 'Overall', ...readTextRows('Pocket Tactics', rows, known, acceptNote) }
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
  fetch: async (known, acceptNote) => parseZzzPocketTacticsTier(await fetchText(SOURCE_URL), known, acceptNote)
}
