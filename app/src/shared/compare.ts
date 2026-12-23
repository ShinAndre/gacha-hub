import type { Character, TierEntry, TierList } from './types'
import { MISSING_NAME, nameKey } from './names'
import { comparable, ratings, tierOrdinal } from './tiers'
import { scaleNotes } from './tier-scale'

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
  /** levels between the two on their common scale; null when they cannot be compared */
  gap: number | null
  /** why the gap is not the one the letters suggest */
  why?: string
}

export interface Comparison {
  /** the modes both lists have, when there is more than one */
  modes: string[]
  /** no mode in common: the lists are compared as a whole */
  whole: boolean
  /** what the common scale does with the labels that differ, in words */
  scale: string | null
  rows: ComparedRow[]
}

const NO_MATCH = 'name:'

/**
 * The same list, where an entry without a character has an id of its own: equal in both lists for the same name, and
 * of that entry alone when the source gives no name.
 */
const withIds = (tl: TierList, list: number): TierList => {
  let nameless = 0
  const idOf = (name: string): string =>
    name === MISSING_NAME ? `nameless:${list}:${nameless++}` : NO_MATCH + nameKey(name)
  return {
    ...tl,
    modes: tl.modes.map((m) => ({
      ...m,
      entries: m.entries.map((e) => ({ ...e, characterId: e.characterId ?? idOf(e.sourceName) }))
    }))
  }
}

type Found = TierEntry & { mode: string }

/**
 * For each character the entry to show when it is not compared: the one in `mode`, else in Overall, else the best on
 * the scale, whatever the order of the page.
 */
function entriesById(tl: TierList, mode?: string): Map<string, Found> {
  const rank = (e: Found): number =>
    e.mode === mode
      ? Infinity
      : e.mode === 'Overall'
        ? Number.MAX_VALUE
        : (tierOrdinal(tl.game ?? 'hsr', tl.source, e.tier) ?? -1)
  const out = new Map<string, Found>()
  for (const m of tl.modes)
    for (const entry of m.entries) {
      const e = { ...entry, mode: m.mode }
      const kept = out.get(e.characterId!)
      if (!kept || rank(e) > rank(kept)) out.set(e.characterId!, e)
    }
  return out
}

/** Characters that the list rates in more than one mode. */
function inSeveralModes(tl: TierList): Set<string> {
  const seen = new Set<string>()
  const several = new Set<string>()
  for (const m of tl.modes)
    for (const id of new Set(m.entries.map((e) => e.characterId!)))
      (seen.has(id) ? several : seen).add(id)
  return several
}

/**
 * Two tier lists side by side, one row per character: largest gap first, then the higher level. With `mode`, one of
 * `modes`, only the characters that a list rates there. The gaps are those of the labels in the tier list (see
 * `comparable`), and the lists are never merged. Null when there is nothing to compare.
 */
export function compareTiers(
  a: TierList,
  b: TierList,
  characters: Character[],
  mode?: string
): Comparison | null {
  const lists = [withIds(a, 0), withIds(b, 1)]
  const shared = lists[0].modes
    .map((m) => m.mode)
    .filter((m) => lists[1].modes.some((n) => n.mode === m))
  const inMode = lists.map((tl) =>
    mode ? { ...tl, modes: tl.modes.filter((m) => m.mode === mode) } : tl
  )
  const [rated, otherRated] = inMode.map(ratings)
  const entries = lists.map((tl) => entriesById(tl, mode))
  const several = lists.map(inSeveralModes)
  const notes = scaleNotes(a, b)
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
    const level = (e: Found | undefined, i: number): ComparedLevel | null =>
      e
        ? {
            tier: e.tier,
            ...(e.mode !== 'Overall' &&
            (!sameMode || !shared.includes(e.mode) || several[i].has(id))
              ? { mode: e.mode }
              : {}),
            ...(e.note ? { note: e.note } : {})
          }
        : null
    const why = pair && notes.why(pair[0].tier, pair[1].tier)
    const heights = found
      .map((e, i) => (e && tierOrdinal(lists[i].game ?? 'hsr', lists[i].source, e.tier)) ?? -1)
      .sort((p, q) => q - p)
    const character = byId.get(id)
    const row: ComparedRow = {
      id,
      name: character?.name ?? x?.sourceName ?? y?.sourceName ?? id,
      ...(character ? { character } : {}),
      ...(!character && (x?.sourceIcon ?? y?.sourceIcon)
        ? { sourceIcon: x?.sourceIcon ?? y?.sourceIcon }
        : {}),
      levels: [level(x, 0), level(y, 1)],
      gap: pair && Math.abs(pair[0].level - pair[1].level),
      ...(why ? { why } : {})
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
    scale: notes.line,
    rows: rows.map((r) => r.row)
  }
}
