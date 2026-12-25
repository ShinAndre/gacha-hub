import { TierListSchema } from '../../../shared/schemas'
import type { TierEntry, TierList } from '../../../shared/types'
import { parseGachaggTiers } from '../added/tier'
import { fetchText } from '../../http'
import type { KnownNames } from '../known-names'
import { loadPage } from '../load-page'
import { requireEntries } from '../page-date'
import { headingTier, pocketgamerList, requireAllTiers } from '../pocketgamer'
import { clean, distinctNames, requireEmptyTier, skipNotes, type AcceptNote } from '../tier-label'
import type { Provider } from '../types'

const GACHAGG_URL = 'https://www.gacha.gg/limbus-company/tier-list'
const POCKETGAMER_URL = 'https://www.pocketgamer.com/limbus-company/tier-list/'
const MIN_GACHAGG = 150
const MIN_POCKETGAMER = 90

/** The page also ranks the E.G.O, which are equipment and not characters: only the identities are kept. */
export function parseLcGachaggTiers(html: string): TierList {
  const list = parseGachaggTiers(html, GACHAGG_URL)
  const modes = list.modes.filter((m) => m.mode === 'Overall')
  requireEntries('gacha.gg', distinctNames(modes.flatMap((m) => m.entries)), MIN_GACHAGG)
  return { ...list, modes }
}

const ASSOCIATIONS =
  /^(Cinq|Devyat'|Dieci|Hana|Liu|Oufi|Seven|Shi|Zwei)(?= (?:North|South|East|West) Section)/

/** "[Wedge Office Rep] Outis", also without one of the brackets, or "[Dieci South Section 4] Rodion" */
const nameOf = (text: string): string =>
  clean(text.replace(/[[\]]/g, ' '))
    .replace(/\bAssociation\b/g, 'Assoc.')
    .replace(ASSOCIATIONS, '$1 Assoc.')

/**
 * PocketGamer Limbus Company tier list page -> TierList: under the heading of each tier, a list with one identity per
 * line. An identity listed twice keeps its first tier. The lists that come after without a tier go to skipNotes.
 */
export function parseLcPocketgamerTier(
  html: string,
  known?: KnownNames,
  acceptNote?: AcceptNote
): TierList {
  const $ = loadPage(html)
  const tiers: string[] = []
  const entries: TierEntry[] = []
  const seen = new Set<string>()
  const unread: string[][] = []
  let tier: string | undefined
  for (const el of $('h2, ul').toArray()) {
    if (el.tagName === 'h2') {
      tier = headingTier(clean($(el).text()))
      continue
    }
    const lines = $(el)
      .children('li')
      .toArray()
      .map((li) => nameOf($(li).text()))
    if (!tier || tiers.includes(tier)) {
      // what comes before the first tier is the menu of the site
      if (tiers.length > 0) unread.push(...lines.map((line) => [line]))
      continue
    }
    const names = lines
      // a banner, not an identity
      .filter((n) => n && !/^E\.G\.O Target Extraction$/i.test(n))
    if (names.length === 0) requireEmptyTier('PocketGamer', tier, '')
    tiers.push(tier)
    for (const sourceName of names) {
      if (seen.has(sourceName)) continue
      seen.add(sourceName)
      entries.push({ characterId: null, sourceName, tier })
    }
  }
  skipNotes('PocketGamer', unread, entries, known, acceptNote)
  requireAllTiers('lc', tiers, acceptNote)
  return pocketgamerList('lc', html, {
    sourceUrl: POCKETGAMER_URL,
    modes: [{ mode: 'Overall', tiers, entries }],
    min: MIN_POCKETGAMER
  })
}

export const lcTierGachagg: Provider<TierList> = {
  id: 'lc.tier.gachagg',
  game: 'lc',
  kind: 'tier',
  label: 'gacha.gg',
  sourceUrl: GACHAGG_URL,
  schema: TierListSchema,
  fetch: async () => parseLcGachaggTiers(await fetchText(GACHAGG_URL))
}

export const lcTierPocketgamer: Provider<TierList> = {
  id: 'lc.tier.pocketgamer',
  game: 'lc',
  kind: 'tier',
  label: 'PocketGamer',
  sourceUrl: POCKETGAMER_URL,
  schema: TierListSchema,
  fetch: async (known, acceptNote) =>
    parseLcPocketgamerTier(await fetchText(POCKETGAMER_URL), known, acceptNote)
}
