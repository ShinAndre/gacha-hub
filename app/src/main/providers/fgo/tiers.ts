import { GAME_DATA } from '../../../shared/game-data'
import { normalizeName } from '../../../shared/names'
import { TierListSchema } from '../../../shared/schemas'
import type { TierList } from '../../../shared/types'
import { fetchText } from '../../http'
import { parseGachaggTiers } from '../added/tier'
import { requireEntries } from '../page-date'
import { distinctNames } from '../tier-label'
import type { Provider } from '../types'
import {
  readRanked,
  readServants,
  servantNames,
  TIER_LIST,
  TIERS,
  type Ranked,
  type Servant
} from './data'

const GACHAGG_URL = 'https://www.gacha.gg/fate-grand-order/tier-list'
/** About three quarters of what each list had in December 2026. */
const MIN_GAMEPRESS = 317
const MIN_GACHAGG = 305

export function toFgoTiers(servants: Servant[], ranked: Ranked[]): TierList {
  const names = servantNames(servants)
  const entries = ranked.flatMap(({ number, tier }) => {
    const sourceName = names.get(number)
    return sourceName ? [{ characterId: String(number), sourceName, tier }] : []
  })
  requireEntries('GamePress', distinctNames(entries), MIN_GAMEPRESS)
  const tiers = Object.values(TIERS).filter((t) => entries.some((e) => e.tier === t))
  return {
    game: 'fgo',
    source: 'GamePress',
    sourceUrl: TIER_LIST,
    modes: [{ mode: 'Overall', tiers, entries }]
  }
}

export const fgoTierGamepress: Provider<TierList> = {
  id: 'fgo.tier.gamepress',
  game: 'fgo',
  kind: 'tier',
  label: 'GamePress',
  sourceUrl: TIER_LIST,
  schema: TierListSchema,
  fetch: async () => toFgoTiers(...(await Promise.all([readServants(), readRanked()])))
}

/**
 * The ids of gacha.gg are the names, written its own way: the characters are found by name. Its lists for the Japanese
 * server also have the Servants the English one does not have yet: they are left out, as nobody can summon them.
 */
export function parseFgoGachaggTiers(html: string, servants: Servant[]): TierList {
  const list = parseGachaggTiers(html, GACHAGG_URL)
  const overall = list.modes.find((m) => m.mode === 'Overall')?.entries ?? []
  requireEntries('gacha.gg', distinctNames(overall), MIN_GACHAGG)
  const here = new Set([...servantNames(servants).values()].map(normalizeName))
  const isHere = (name: string): boolean => {
    const key = normalizeName(name)
    return here.has(key) || Object.hasOwn(GAME_DATA.fgo.aliases, key)
  }
  return {
    ...list,
    modes: list.modes.map((m) => ({
      ...m,
      entries: m.entries
        .filter((e) => isHere(e.sourceName))
        .map((e) => ({ ...e, characterId: null }))
    }))
  }
}

export const fgoTierGachagg: Provider<TierList> = {
  id: 'fgo.tier.gachagg',
  game: 'fgo',
  kind: 'tier',
  label: 'gacha.gg',
  sourceUrl: GACHAGG_URL,
  schema: TierListSchema,
  fetch: async () => {
    const [servants, html] = await Promise.all([readServants(), fetchText(GACHAGG_URL)])
    return parseFgoGachaggTiers(html, servants)
  }
}
