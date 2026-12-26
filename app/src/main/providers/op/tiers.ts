import { TierListSchema } from '../../../shared/schemas'
import type { TierList } from '../../../shared/types'
import { fetchText } from '../../http'
import { parseGachaggTiers } from '../added/tier'
import { requireEntries } from '../page-date'
import { distinctNames } from '../tier-label'
import type { Provider } from '../types'
import { heroName, OUTERPEDIA, readOp, type OpData } from './data'

const GACHAGG_URL = 'https://www.gacha.gg/outerplane/tier-list'
/** About three quarters of what each list had in December 2026; gacha.gg ranks only the best known. */
const MIN = { PvE: 99, PvP: 72 }
const MIN_GACHAGG = 42
const TIERS = ['S', 'A', 'B', 'C', 'D', 'E']

/** The two lists of Outerpedia. In the one for the arena not everybody is ranked. */
export function toOpTiers(
  heroes: OpData<'heroes'>,
  slugs: OpData<'slugs'>,
  reviews: OpData<'reviews'>
): TierList {
  const listOf = (mode: keyof typeof MIN, by: 'rank' | 'rankPvp'): TierList['modes'][number] => {
    const entries = Object.entries(slugs).flatMap(([characterId, number]) => {
      const tier = reviews[number]?.[by]
      return tier && heroes[number]
        ? [{ characterId, sourceName: heroName(heroes[number]), tier }]
        : []
    })
    const unknown = entries.find((e) => !TIERS.includes(e.tier))
    if (unknown) throw new Error(`Outerpedia: tier "${unknown.tier}" (format changed?)`)
    requireEntries(`Outerpedia (${mode})`, distinctNames(entries), MIN[mode])
    entries.sort((a, b) => TIERS.indexOf(a.tier) - TIERS.indexOf(b.tier))
    return { mode, tiers: TIERS.filter((t) => entries.some((e) => e.tier === t)), entries }
  }
  return {
    source: 'Outerpedia',
    sourceUrl: `${OUTERPEDIA}/tierlistpve`,
    modes: [listOf('PvE', 'rank'), listOf('PvP', 'rankPvp')]
  }
}

export const opTierOuterpedia: Provider<TierList> = {
  id: 'op.tier.outerpedia',
  game: 'op',
  kind: 'tier',
  label: 'Outerpedia',
  sourceUrl: `${OUTERPEDIA}/tierlistpve`,
  schema: TierListSchema,
  fetch: async () =>
    toOpTiers(...(await Promise.all([readOp('heroes'), readOp('slugs'), readOp('reviews')])))
}

/** The ids of gacha.gg are the names, written its own way: the characters are found by name. */
export function parseOpGachaggTiers(html: string): TierList {
  const list = parseGachaggTiers(html, GACHAGG_URL)
  requireEntries('gacha.gg', distinctNames(list.modes.flatMap((m) => m.entries)), MIN_GACHAGG)
  return {
    ...list,
    modes: list.modes.map((m) => ({
      ...m,
      entries: m.entries.map((e) => ({ ...e, characterId: null }))
    }))
  }
}

export const opTierGachagg: Provider<TierList> = {
  id: 'op.tier.gachagg',
  game: 'op',
  kind: 'tier',
  label: 'gacha.gg',
  sourceUrl: GACHAGG_URL,
  schema: TierListSchema,
  fetch: async () => parseOpGachaggTiers(await fetchText(GACHAGG_URL))
}
