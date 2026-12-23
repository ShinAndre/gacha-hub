import type { Character, TierEntry, TierList } from './types'
import { normalizeName } from './names'
import { comparable, ratings, tierOrdinal } from './tiers'

export interface ComparedLevel {
  /** as the source writes it */
  tier: string
  /** the mode it comes from, only when that has to be said */
  mode?: string
  /** see TierEntry.note */
  note?: string[]
}

export interface ComparedRow {
  id: string
  name: string
  /** missing for a name the app could not match */
  character?: Character
  sourceIcon?: string
  /** one per list; null when that list does not have the character */
  levels: [ComparedLevel | null, ComparedLevel | null]
  /** levels between the two on their common scale, 0 when less than one; null when they cannot be compared */
  gap: number | null
}

export interface Comparison {
  /** the modes both lists have, when there is more than one */
  modes: string[]
  /** no mode in common: the lists are compared as a whole */
  whole: boolean
  /** a letter both sources use for a different level: list `higher` puts it `by` levels above the other */
  sameLetter?: { tier: string; higher: 0 | 1; by: number }
  rows: ComparedRow[]
}

const NO_MATCH = 'name:'

/** The same list, where a name without a character has an id of its own, equal for the same name in both lists. */
const withIds = (tl: TierList): TierList => ({
  ...tl,
  modes: tl.modes.map((m) => ({
    ...m,
    entries: m.entries.map((e) => ({ ...e, characterId: e.characterId ?? NO_MATCH + normalizeName(e.sourceName) }))
  }))
})

type Found = TierEntry & { mode: string }

/** For each character its entry in the first mode that has it, by the order of `first`, Overall and the others. */
function entriesById(tl: TierList, first: string[]): Map<string, Found> {
  const order = [...first, 'Overall']
  const place = (mode: string): number => (order.includes(mode) ? order.indexOf(mode) : order.length)
  const out = new Map<string, Found>()
  for (const { mode, entries } of [...tl.modes].sort((a, b) => place(a.mode) - place(b.mode)))
    for (const e of entries) if (!out.has(e.characterId!)) out.set(e.characterId!, { ...e, mode })
  return out
}

function sameLetter(a: TierList, b: TierList): Comparison['sameLetter'] {
  const [used, usedToo] = [a, b].map((tl) => new Set(tl.modes.flatMap((m) => m.tiers)))
  for (const tier of used) {
    const [x, y] = [a, b].map((tl) => tierOrdinal(tl.game ?? 'hsr', tl.source, tier))
    if (usedToo.has(tier) && x !== null && y !== null && Math.abs(x - y) >= 1)
      return { tier, higher: x > y ? 0 : 1, by: Math.abs(x - y) }
  }
  return undefined
}

/**
 * Two tier lists side by side, one row per character: largest gap first, then the higher level. With `mode`, one of
 * `modes`, only the characters that a list rates there. The gaps are those of the labels in the tier list (see
 * `comparable`), and the lists are never merged. Null when there is nothing to compare.
 */
export function compareTiers(a: TierList, b: TierList, characters: Character[], mode?: string): Comparison | null {
  const lists = [withIds(a), withIds(b)]
  const shared = lists[0].modes.map((m) => m.mode).filter((m) => lists[1].modes.some((n) => n.mode === m))
  const inMode = lists.map((tl) => (mode ? { ...tl, modes: tl.modes.filter((m) => m.mode === mode) } : tl))
  const [rated, otherRated] = inMode.map(ratings)
  const entries = lists.map((tl) => entriesById(tl, mode ? [mode] : shared))
  const byId = new Map(characters.map((c) => [c.id, c]))
  const ids = new Set([
    ...inMode.flatMap((tl) => tl.modes.flatMap((m) => m.entries.map((e) => e.characterId!))),
    ...(mode ? [] : byId.keys())
  ])

  const rows = [...ids].map((id) => {
    const pair = comparable(rated, otherRated, id)
    const found = lists.map((tl, i): Found | undefined => {
      if (!pair) return entries[i].get(id)
      // the very entry that was compared
      const m = tl.modes.find((x) => x.mode === pair[i].mode)
      const e = m?.entries.find((x) => x.characterId === id && x.tier === pair[i].tier)
      return e && { ...e, mode: pair[i].mode }
    })
    const [x, y] = found
    const sameMode = !x || !y || x.mode === y.mode
    const level = (e: Found | undefined): ComparedLevel | null =>
      e
        ? {
            tier: e.tier,
            ...(e.mode !== 'Overall' && (!sameMode || !shared.includes(e.mode)) ? { mode: e.mode } : {}),
            ...(e.note ? { note: e.note } : {})
          }
        : null
    const apart = pair && Math.abs(pair[0].level - pair[1].level)
    const heights = found
      .map((e, i) => (e && tierOrdinal(lists[i].game ?? 'hsr', lists[i].source, e.tier)) ?? -1)
      .sort((p, q) => q - p)
    const character = byId.get(id)
    const row: ComparedRow = {
      id,
      name: character?.name ?? x?.sourceName ?? y?.sourceName ?? id,
      ...(character ? { character } : {}),
      ...(!character && (x?.sourceIcon ?? y?.sourceIcon) ? { sourceIcon: x?.sourceIcon ?? y?.sourceIcon } : {}),
      levels: [level(x), level(y)],
      gap: apart === null ? null : apart < 1 ? 0 : apart
    }
    return { row, heights, rated: found.some(Boolean) }
  })
  if (!rows.some(({ row }) => row.gap !== null)) return null
  rows.sort(
    (p, q) =>
      (q.row.gap ?? -1) - (p.row.gap ?? -1) ||
      Number(q.rated) - Number(p.rated) ||
      q.heights[0] - p.heights[0] ||
      q.heights[1] - p.heights[1] ||
      p.row.name.localeCompare(q.row.name, 'en')
  )
  return {
    modes: shared.length > 1 ? shared : [],
    whole: shared.length === 0,
    sameLetter: sameLetter(a, b),
    rows: rows.map((r) => r.row)
  }
}
