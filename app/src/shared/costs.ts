import { slugOf } from './added-id'
import type { AddedGameId, GameId } from './types'

export interface CostItem {
  name: string
  count: number
  /** address of its picture */
  icon?: string
}

/** One of the things to raise: the levels, a skill, a module... */
export interface CostPart {
  name: string
  items: CostItem[]
  /** paid with other copies of the character: shown apart, and not in the total */
  copies?: true
}

/** What it takes to bring a character from the first level to the last. */
/** Raised when the app counts more than before: the copies kept from an older version are read again. */
export const COSTS_VERSION = 3

export interface Costs {
  version: typeof COSTS_VERSION
  characterId: string
  /** what counts as maxed, in the words of the game */
  goal: string
  parts: CostPart[]
  /** what the sources do not say, or what depends on the player */
  notes: string[]
  sources: { label: string; url: string }[]
}

/** The same thing in several lists is counted once, with its picture; the order is that of the first time. */
export function addUp(lists: CostItem[][]): CostItem[] {
  const total = new Map<string, CostItem>()
  for (const item of lists.flat()) {
    const known = total.get(item.name)
    if (!known) total.set(item.name, { ...item })
    else {
      known.count += item.count
      known.icon ??= item.icon
    }
  }
  return [...total.values()]
}

/** Everything but the copies of the character. */
export const totalOf = (costs: Costs): CostItem[] =>
  addUp(costs.parts.filter((p) => !p.copies).map((p) => p.items))

const LABELS: Partial<Record<GameId, string>> = {
  zzz: 'Game8, Kaption and ONE Esports',
  ak: 'gacha.gg and ArknightsGamedata',
  ef: 'gacha.gg and Kaption',
  lc: 'GachaData',
  czn: 'gacha.gg and GachaData',
  ww: 'Game8 and WutheringWaves_Data',
  op: 'Outerpedia',
  fgo: 'Atlas Academy'
}
/** The source of the costs of a game, asked only for the character that is open. */
export const costsSource = (game: GameId): { id: string; kind: 'costs'; label: string } => ({
  id: `${game}.costs`,
  kind: 'costs',
  label: `${LABELS[game] ?? 'gacha.gg'} (costs)`
})

const SLUGS: Partial<Record<GameId, string>> = {
  hsr: 'honkai-star-rail',
  zzz: 'zenless-zone-zero',
  ak: 'arknights',
  ef: 'arknights-endfield',
  lc: 'limbus-company',
  sp: 'silver-palace',
  czn: 'chaos-zero-nightmare',
  ww: 'wuthering-waves',
  op: 'outerplane',
  fgo: 'fate-grand-order'
}
/** Address of a game at gacha.gg. */
export const gachaggSlug = (game: GameId): string => SLUGS[game] ?? slugOf(game as AddedGameId)
