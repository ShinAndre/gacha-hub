import * as cheerio from 'cheerio'
import { fetchText } from '../../http'
import { normalizeName } from '../../../shared/names'
import { TierListSchema } from '../../../shared/schemas'
import type { TierEntry, TierList } from '../../../shared/types'
import { clean, headingTier, pocketgamerList, requireAllTiers } from '../pocketgamer'
import { requireEmptyTier } from '../strict-list'
import type { Provider } from '../types'

const SOURCE_URL = 'https://www.pocketgamer.com/chaos-zero-nightmare/tier-list/'
const MIN_ENTRIES = 29

/**
 * PocketGamer Chaos Zero Nightmare tier list page -> TierList: one section per tier ("1 S Tier") with a list of names.
 * A combatant may be in two of them: resolveTier keeps the better one. Throws with fewer than 29 names, when
 * an item is blank, or when a section is no known tier or one is missing, so the old cache is kept.
 */
export function parseCznPocketgamerTier(html: string): TierList {
  const $ = cheerio.load(html)
  const tiers: string[] = []
  const entries: TierEntry[] = []
  for (const section of $('.list-entry').toArray()) {
    const items = $(section).find('li').toArray()
    const heading = clean($(section).find('h2, h3').first().text())
    if (items.length === 0 && !/\btier\b/i.test(heading)) continue
    const tier = headingTier('czn', heading)
    const names = items.map((li) => clean($(li).text()))
    if (names.length === 0) requireEmptyTier('PocketGamer', tier, '')
    tiers.push(tier)
    for (const sourceName of names) {
      if (normalizeName(sourceName)) entries.push({ characterId: null, sourceName, tier })
      else requireEmptyTier('PocketGamer', tier, sourceName)
    }
  }
  requireAllTiers('czn', tiers)
  return pocketgamerList('czn', html, { sourceUrl: SOURCE_URL, tiers, entries, min: MIN_ENTRIES })
}

export const cznTierPocketgamer: Provider<TierList> = {
  id: 'czn.tier.pocketgamer',
  game: 'czn',
  kind: 'tier',
  label: 'PocketGamer',
  sourceUrl: SOURCE_URL,
  schema: TierListSchema,
  fetch: async () => parseCznPocketgamerTier(await fetchText(SOURCE_URL))
}
