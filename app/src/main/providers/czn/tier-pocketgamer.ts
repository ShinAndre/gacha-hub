import { fetchText } from '../../http'
import { normalizeName } from '../../../shared/names'
import { TierListSchema } from '../../../shared/schemas'
import type { TierEntry, TierList } from '../../../shared/types'
import type { KnownNames } from '../known-names'
import { headingTier, pocketgamerList, requireAllTiers } from '../pocketgamer'
import { clean, requireClosed, requireEmptyTier, skipNotes, type AcceptNote } from '../tier-label'
import type { Provider } from '../types'
import { loadPage } from '../load-page'

const SOURCE_URL = 'https://www.pocketgamer.com/chaos-zero-nightmare/tier-list/'
const MIN_ENTRIES = 29

/**
 * PocketGamer Chaos Zero Nightmare tier list page -> TierList: one section per tier ("1 S Tier") with a list of names.
 * A combatant may be in two of them: resolveTier keeps the better one. Throws with fewer than 29 names, when
 * an item is blank, when a tier is missing or when a section that is no tier has other characters (see skipNotes),
 * so the old cache is kept.
 */
export function parseCznPocketgamerTier(
  html: string,
  known?: KnownNames,
  acceptNote?: AcceptNote
): TierList {
  const $ = loadPage(html, { sourceCodeLocationInfo: true })
  const tiers: string[] = []
  const entries: TierEntry[] = []
  const unread: string[][] = []
  for (const section of $('.list-entry').toArray()) {
    const items = $(section).find('li').toArray()
    const heading = clean($(section).find('h2, h3').first().text())
    if (items.length === 0 && !/\btier\b/i.test(heading)) continue
    requireClosed('PocketGamer', section)
    const tier = headingTier(heading)
    const names = items.map((li) => clean($(li).text()))
    if (!tier) {
      unread.push([heading, names.join(', ')])
      continue
    }
    if (names.length === 0) requireEmptyTier('PocketGamer', tier, '')
    if (!tiers.includes(tier)) tiers.push(tier)
    for (const sourceName of names) {
      if (normalizeName(sourceName)) entries.push({ characterId: null, sourceName, tier })
      else requireEmptyTier('PocketGamer', tier, sourceName)
    }
  }
  skipNotes('PocketGamer', unread, entries, known, acceptNote)
  requireAllTiers('czn', tiers, acceptNote)
  return pocketgamerList('czn', html, {
    sourceUrl: SOURCE_URL,
    modes: [{ mode: 'Overall', tiers, entries }],
    min: MIN_ENTRIES
  })
}

export const cznTierPocketgamer: Provider<TierList> = {
  id: 'czn.tier.pocketgamer',
  game: 'czn',
  kind: 'tier',
  label: 'PocketGamer',
  sourceUrl: SOURCE_URL,
  schema: TierListSchema,
  fetch: async (known, acceptNote) =>
    parseCznPocketgamerTier(await fetchText(SOURCE_URL), known, acceptNote)
}
