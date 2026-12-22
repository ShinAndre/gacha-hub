import * as cheerio from 'cheerio'
import { fetchText } from '../../http'
import { TierListSchema } from '../../../shared/schemas'
import type { TierEntry, TierList } from '../../../shared/types'
import type { Provider } from '../types'
import { MIN_ENTRIES, readPageDate } from '../page-date'

const SOURCE_URL = 'https://game8.co/games/Honkai-Star-Rail/archives/409604'

/**
 * Game8 HSR tier list page -> TierList.
 * One table (header "Tier | Characters"), one row per tier ("SS Tier", "S+ Tier", …),
 * characters as linked images whose alt is "Star Rail - <name>".
 * Throws when the layout is unrecognised or there are < 20 entries, so the old cache is kept.
 */
export function parseGame8Tier(html: string): TierList {
  const $ = cheerio.load(html)
  const tiers: string[] = []
  const entries: TierEntry[] = []

  $('table').each((_, table) => {
    const head = $(table).find('tr').first().text().replace(/\s+/g, ' ').trim()
    if (!/^Tier Characters$/.test(head)) return
    $(table)
      .find('tr')
      .slice(1)
      .each((__, row) => {
        const tier = $(row).children('th').first().text().replace(/\s+/g, ' ').replace(/\s*Tier$/i, '').trim()
        if (!tier) return
        if (!tiers.includes(tier)) tiers.push(tier)
        $(row)
          .find('a.a-link > img')
          .each((___, img) => {
            const sourceName = ($(img).attr('alt') ?? '').replace(/^Star Rail\s*-\s*/i, '').trim()
            if (!sourceName) return
            const entry: TierEntry = { characterId: null, sourceName, tier }
            const icon = $(img).attr('data-src')
            if (icon?.startsWith('https://')) entry.sourceIcon = icon
            entries.push(entry)
          })
      })
  })

  if (entries.length < MIN_ENTRIES) {
    throw new Error(`Game8: ${entries.length} entries in the tier list, expected at least ${MIN_ENTRIES} (layout changed?)`)
  }
  const out: TierList = { source: 'Game8', sourceUrl: SOURCE_URL, modes: [{ mode: 'Overall', tiers, entries }] }
  const sourceUpdated = readPageDate(html)
  if (sourceUpdated) out.sourceUpdated = sourceUpdated
  const version = /^\s*(\d+\.\d+)\b/.exec($('title').first().text())?.[1] ?? /Version (\d+\.\d+)/.exec($('h2').text())?.[1]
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
  fetch: async () => parseGame8Tier(await fetchText(SOURCE_URL))
}
