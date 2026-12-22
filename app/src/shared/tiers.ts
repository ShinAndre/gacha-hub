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

function ordinals(tl: TierList): Map<string, number> {
  const out = new Map<string, number>()
  for (const m of tl.modes)
    for (const e of m.entries) {
      if (!e.characterId) continue
      const o = tierOrdinal(tl.game ?? 'hsr', tl.source, e.tier)
      if (o !== null && !out.has(e.characterId)) out.set(e.characterId, o)
    }
  return out
}

/** Characters rated by two or more lists with a gap of at least 2 levels on the common scale. */
export function disagreements(tiers: TierList[]): Set<string> {
  const maps = tiers.map(ordinals)
  const out = new Set<string>()
  const ids = new Set(maps.flatMap((m) => [...m.keys()]))
  for (const id of ids) {
    const vals = maps.map((m) => m.get(id)).filter((v): v is number => v !== undefined)
    if (vals.length >= 2 && Math.max(...vals) - Math.min(...vals) >= 2) out.add(id)
  }
  return out
}

/** Characters with no entry in any tier list ("not rated yet"). */
export function unratedCharacters(chars: Character[], tiers: TierList[]): Character[] {
  const rated = new Set(tiers.flatMap((t) => [...ordinals(t).keys()]))
  // entries with an unknown tier label still count as rated
  for (const t of tiers) for (const m of t.modes) for (const e of m.entries) if (e.characterId) rated.add(e.characterId)
  return chars.filter((c) => !rated.has(c.id))
}

/** Row for entries whose tier is not in the mode's declared list. */
export const OTHER_TIER = 'Other'

/** Tier of a character in a list (first mode that rates it), or null. */
export function tierOf(tl: TierList, id: string): string | null {
  for (const m of tl.modes) for (const e of m.entries) if (e.characterId === id) return e.tier
  return null
}

/** Declared tiers in order, then "Other" for unknown labels; empty rows are left out. */
export function tierRows(mode: TierList['modes'][number]): { tier: string; entries: TierEntry[] }[] {
  return [...mode.tiers, OTHER_TIER]
    .map((tier) => ({
      tier,
      entries: mode.entries.filter((e) => (tier === OTHER_TIER ? !mode.tiers.includes(e.tier) : e.tier === tier))
    }))
    .filter((r) => r.entries.length > 0)
}

/** Note for disagreeing characters: the tier given by every other list ("Beebom: B"). */
export function disagreementNotes(tiers: TierList[], current: number): (id: string) => string | undefined {
  const gaps = disagreements(tiers)
  const others = tiers.filter((_, i) => i !== current)
  return (id) => {
    if (!gaps.has(id)) return undefined
    const parts = others.map((o) => [o.source, tierOf(o, id)] as const).filter(([, t]) => t !== null)
    return parts.map(([s, t]) => `${s}: ${t}`).join(' · ') || undefined
  }
}
