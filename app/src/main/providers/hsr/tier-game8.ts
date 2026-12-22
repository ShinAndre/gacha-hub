import * as cheerio from 'cheerio'
import { fetchText } from '../../http'
import { TierListSchema } from '../../../shared/schemas'
import type { TierEntry, TierList } from '../../../shared/types'
import type { Provider } from '../types'
import { readPageDate, requireEntries } from '../page-date'
import { MISSING_NAME, requireNames, requireTier } from '../tier-label'

const SOURCE_URL = 'https://game8.co/games/Honkai-Star-Rail/archives/409604'
const MIN_ENTRIES = 70

/**
 * Game8 HSR tier list page -> TierList.
 * One table (header "Tier | Characters"), one row per tier ("SS Tier", "S+ Tier", …),
 * characters as linked images whose alt is "Star Rail - <name>".
 * Throws when the layout is unrecognised, a row with characters has no readable tier or there are < 70 entries, so the old cache is kept.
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
        const label = $(row).children('th').first().text().replace(/\s+/g, ' ').replace(/\s*Tier$/i, '').trim()
        const names = $(row)
          .find('a.a-link > img')
          .toArray()
          .map((img) => ($(img).attr('alt') ?? '').replace(/^Star Rail\s*-\s*/i, '').trim() || MISSING_NAME)
        if (names.length === 0) return
        const tier = requireTier('Game8', label)
        if (!tiers.includes(tier)) tiers.push(tier)
        // no sourceIcon: the pictures are on img.game8.co (see isBlockedImage)
        entries.push(...names.map((sourceName) => ({ characterId: null, sourceName, tier })))
      })
  })

  requireEntries('Game8', entries.length, MIN_ENTRIES)
  requireNames('Game8', [{ mode: 'Overall', tiers, entries }])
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
