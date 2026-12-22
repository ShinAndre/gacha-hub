import type { Character, GameId, TierEntry, TierList } from './types'
import { GAME_DATA } from './game-data'
import { isBlockedImage } from './imgUrl'
import { characterFinder } from './names'

/** Level of a tier on the scale the sources of a game share (higher = better), null when unknown. */
export function tierOrdinal(game: GameId, source: string, tier: string): number | null {
  const { scales } = GAME_DATA[game]
  const scale = Object.hasOwn(scales, source) ? scales[source] : {}
  return Object.hasOwn(scale, tier) ? scale[tier] : null
}

/**
 * Fills characterId on every entry by name matching; unmatched entries keep null and are all kept.
 * A character listed more than once in a mode keeps its best tier.
 */
export function resolveTier(tl: TierList, chars: Character[], game: GameId): TierList {
  const find = characterFinder(chars, GAME_DATA[game].aliases)
  const resolve = ({ sourceIcon, ...e }: TierEntry): TierEntry => {
    const found = e.characterId ? null : find(e.sourceName)
    return {
      ...e,
      characterId: e.characterId ?? found?.character.id ?? null,
      ...(found?.other ? { note: e.sourceName } : {}),
      // caches of earlier versions still have pictures that may not be downloaded
      ...(sourceIcon && !isBlockedImage(sourceIcon) ? { sourceIcon } : {})
    }
  }
  return {
    ...tl,
    game,
    modes: tl.modes.map((m) => {
      const position = (tier: string): number => (m.tiers.includes(tier) ? m.tiers.indexOf(tier) : m.tiers.length)
      const better = (a: string, b: string): boolean => {
        const [x, y] = [tierOrdinal(game, tl.source, a), tierOrdinal(game, tl.source, b)]
        return x !== null && y !== null ? x > y : position(a) < position(b)
      }
      const entries = m.entries.map(resolve)
      const best = new Map<string, TierEntry>()
      for (const e of entries) {
        const kept = e.characterId && best.get(e.characterId)
        if (e.characterId && (!kept || better(e.tier, kept.tier))) best.set(e.characterId, e)
      }
      return { ...m, entries: entries.filter((e) => !e.characterId || best.get(e.characterId) === e) }
    })
  }
}

type Rating = { tier: string; level: number }
/** For each mode, the characters whose tier is on the scale. */
type Ratings = { mode: string; byId: Map<string, Rating> }[]

function ratings(tl: TierList): Ratings {
  return tl.modes.map(({ mode, entries }) => {
    const byId = new Map<string, Rating>()
    for (const { characterId, tier } of entries) {
      const level = tierOrdinal(tl.game ?? 'hsr', tl.source, tier)
      if (characterId && level !== null && !byId.has(characterId)) byId.set(characterId, { tier, level })
    }
    return { mode, byId }
  })
}

/**
 * The two ratings of a character that can be compared: from the first mode with the same name where both
 * lists rate it, otherwise from the main (first) mode of each. Null when there are none.
 */
function comparable(a: Ratings, b: Ratings, id: string): [Rating, Rating] | null {
  const pair = (x?: Ratings[number], y?: Ratings[number]): [Rating, Rating] | null => {
    const [p, q] = [x?.byId.get(id), y?.byId.get(id)]
    return p && q ? [p, q] : null
  }
  for (const m of a) {
    const same = pair(m, b.find((n) => n.mode === m.mode))
    if (same) return same
  }
  return pair(a[0], b[0])
}

/** Per disagreeing character, the compared tiers: `shown[i][j]` is the tier of list j when compared with list i. */
function gaps(tiers: TierList[]): Map<string, (string | undefined)[][]> {
  const all = tiers.map(ratings)
  const out = new Map<string, (string | undefined)[][]>()
  for (const id of new Set(all.flatMap((r) => r.flatMap((m) => [...m.byId.keys()])))) {
    const shown: (string | undefined)[][] = tiers.map(() => [])
    let apart = false
    for (let i = 0; i < all.length; i++)
      for (let j = i + 1; j < all.length; j++) {
        const pair = comparable(all[i], all[j], id)
        if (!pair) continue
        shown[i][j] = pair[1].tier
        shown[j][i] = pair[0].tier
        apart ||= Math.abs(pair[0].level - pair[1].level) >= 2
      }
    if (apart) out.set(id, shown)
  }
  return out
}

/** Characters that two lists rate at least 2 levels apart on the common scale. */
export function disagreements(tiers: TierList[]): Set<string> {
  return new Set(gaps(tiers).keys())
}

/** Characters with no entry in any tier list ("not rated yet"). An unknown tier label still counts as rated. */
export function unratedCharacters(chars: Character[], tiers: TierList[]): Character[] {
  const rated = new Set(tiers.flatMap((t) => t.modes.flatMap((m) => m.entries.map((e) => e.characterId))))
  return chars.filter((c) => !rated.has(c.id))
}

/** Row for entries whose tier is not in the mode's declared list. */
export const OTHER_TIER = 'Other'

/** Declared tiers in order, then "Other" for unknown labels; empty rows are left out. */
export function tierRows(mode: TierList['modes'][number]): { tier: string; entries: TierEntry[] }[] {
  return [...mode.tiers, OTHER_TIER]
    .map((tier) => ({
      tier,
      entries: mode.entries.filter((e) => (tier === OTHER_TIER ? !mode.tiers.includes(e.tier) : e.tier === tier))
    }))
    .filter((r) => r.entries.length > 0)
}

/** Note for disagreeing characters: the tier each other list was compared with ("Beebom: B"). */
export function disagreementNotes(tiers: TierList[], current: number): (id: string) => string | undefined {
  const apart = gaps(tiers)
  return (id) => {
    const shown = apart.get(id)?.[current]
    if (!shown) return undefined
    const parts = tiers.flatMap((t, i) => (shown[i] === undefined ? [] : [`${t.source}: ${shown[i]}`]))
    return parts.join(' · ') || undefined
  }
}
