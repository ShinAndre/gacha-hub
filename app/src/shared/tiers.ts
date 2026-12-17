import type { Character, TierList } from './types'
import { HSR_ALIASES, matchCharacter } from './names'

/** Common scale: higher = better. Game8 and Beebom share SS/S/A/B/C; Game8 adds S+, Beebom adds D. */
const SCALES: Record<string, Record<string, number>> = {
  Game8: { SS: 6, 'S+': 5, S: 4, A: 3, B: 2, C: 1 },
  Beebom: { SS: 6, S: 4, A: 3, B: 2, C: 1, D: 0 }
}

export function tierOrdinal(source: string, tier: string): number | null {
  const scale = SCALES[source]
  return scale && Object.hasOwn(scale, tier) ? scale[tier] : null
}

/** Fills characterId on every entry by name matching; unmatched entries keep null. */
export function resolveTier(tl: TierList, chars: Character[]): TierList {
  return {
    ...tl,
    modes: tl.modes.map((m) => ({
      ...m,
      entries: m.entries.map((e) => ({
        ...e,
        characterId: e.characterId ?? matchCharacter(e.sourceName, chars, HSR_ALIASES)?.id ?? null
      }))
    }))
  }
}

function ordinals(tl: TierList): Map<string, number> {
  const out = new Map<string, number>()
  for (const m of tl.modes)
    for (const e of m.entries) {
      if (!e.characterId) continue
      const o = tierOrdinal(tl.source, e.tier)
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

/** Characters with no entry in any tier list ("non ancora valutato"). */
export function unratedCharacters(chars: Character[], tiers: TierList[]): Character[] {
  const rated = new Set(tiers.flatMap((t) => [...ordinals(t).keys()]))
  // entries with an unknown tier label still count as rated
  for (const t of tiers) for (const m of t.modes) for (const e of m.entries) if (e.characterId) rated.add(e.characterId)
  return chars.filter((c) => !rated.has(c.id))
}
