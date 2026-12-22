import * as cheerio from 'cheerio'
import { fetchText } from '../../http'
import { normalizeName } from '../../../shared/names'
import { TierListSchema } from '../../../shared/schemas'
import type { TierEntry, TierList } from '../../../shared/types'
import type { Provider } from '../types'
import { MIN_ENTRIES, readPageDate } from '../page-date'

const SOURCE_URL = 'https://beebom.com/honkai-star-rail-character-tier-list/'

/** "SS", "S+", "A", "T0.5"; the first cell of a row with a note or an advert is none of these. */
const TIER_LABEL = /^(?:S{1,3}|[A-F])[+-]?$|^T\d(?:\.\d)?$/

/**
 * Beebom HSR tier list page -> TierList.
 * The overall table has header "Tier | Characters": one row per tier, names comma-separated.
 * Rows that are not a tier are skipped, and a name listed again keeps its first (highest) tier.
 * Throws when the layout is unrecognised or there are < 20 entries, so the old cache is kept.
 */
export function parseBeebomTier(html: string): TierList {
  const $ = cheerio.load(html)
  const tiers: string[] = []
  const entries: TierEntry[] = []
  const seen = new Set<string>()

  $('table').each((_, table) => {
    if (entries.length > 0) return // only the first (overall) table
    const head = $(table).find('tr').first().text().replace(/\s+/g, ' ').trim()
    if (head.replace(/ /g, '') !== 'TierCharacters') return
    $(table)
      .find('tr')
      .slice(1)
      .each((__, row) => {
        const cells = $(row).children('td')
        const tier = cells.first().text().replace(/\s+/g, ' ').trim()
        if (!TIER_LABEL.test(tier)) return
        for (const raw of cells.eq(1).text().split(',')) {
          const sourceName = raw.replace(/\s+/g, ' ').trim()
          const key = normalizeName(sourceName)
          if (!key || seen.has(key)) continue
          seen.add(key)
          if (!tiers.includes(tier)) tiers.push(tier)
          entries.push({ characterId: null, sourceName, tier })
        }
      })
  })

  if (entries.length < MIN_ENTRIES) {
    throw new Error(`Beebom: ${entries.length} entries in the tier list, expected at least ${MIN_ENTRIES} (layout changed?)`)
  }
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
