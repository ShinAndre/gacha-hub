import * as cheerio from 'cheerio'
import { fetchText } from '../../http'
import { TierListSchema } from '../../../shared/schemas'
import type { TierList } from '../../../shared/types'
import type { Provider } from '../types'
import { readPageDate, requireEntries } from '../page-date'
import { readTextRows } from '../tier-label'

const SOURCE_URL = 'https://beebom.com/honkai-star-rail-character-tier-list/'
const MIN_ENTRIES = 68

/**
 * Beebom HSR tier list page -> TierList.
 * The overall table has header "Tier | Characters": one row per tier, names comma-separated.
 * See readTextRows for notes and names listed twice.
 * Throws when the layout is unrecognised, a tier cannot be read or there are < 68 entries, so the old cache is kept.
 */
export function parseBeebomTier(html: string): TierList {
  const $ = cheerio.load(html)
  const clean = (t: string): string => t.replace(/\s+/g, ' ').trim()
  const rowsOf = (table: Parameters<typeof $>[0]): [string, string][] =>
    $(table)
      .find('tr')
      .toArray()
      .slice(1)
      .map((row) => {
        const cells = $(row).children('td')
        return [clean(cells.first().text()), clean(cells.eq(1).text())]
      })
  // the first table with that header and with names is the overall one
  const rows = $('table')
    .toArray()
    .filter((t) => $(t).find('tr').first().text().replace(/\s+/g, '') === 'TierCharacters')
    .map(rowsOf)
    .find((r) => r.some(([, names]) => names))
  const { tiers, entries } = readTextRows('Beebom', rows ?? [])

  requireEntries('Beebom', entries.length, MIN_ENTRIES)
  const out: TierList = { source: 'Beebom', sourceUrl: SOURCE_URL, modes: [{ mode: 'Overall', tiers, entries }] }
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
  fetch: async () => parseBeebomTier(await fetchText(SOURCE_URL))
}
