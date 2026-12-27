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
 * "Chongyue Utage": two names with no separator between them. Only when both halves are the own names of
 * characters that are not in `listed`, and in one way; else null. Brackets hold another name of the same character.
 */
function splitJoined(
  name: string,
  find: ReturnType<typeof characterFinder>,
  listed: Set<string>
): [string, string] | null {
  if (/[()[\]]/.test(name)) return null
  const words = name.trim().split(/\s+/)
  const splits = words
    .slice(1)
    .map((_, i): [string, string] => [
      words.slice(0, i + 1).join(' '),
      words.slice(i + 1).join(' ')
    ])
    .filter((halves) => halves.every((h) => find(h)?.other === false))
  if (splits.length !== 1) return null
  return splits[0].some((h) => listed.has(find(h)!.character.id)) ? null : splits[0]
}

/**
 * Fills characterId on every entry by name matching; unmatched entries keep null and are all kept.
 * A character listed more than once in a mode keeps its best tier: by the scale or, when the mode has a tier that is
 * not on it, by the place on the page. `note` names all that the source ranks there, when it is not just the character.
 */
export function resolveTier(tl: TierList, chars: Character[], game: GameId): TierList {
  const find = characterFinder(chars, GAME_DATA[game].aliases)
  const findOwnName = characterFinder(chars)
  const separate = (entries: TierEntry[]): TierEntry[] => {
    if (!GAME_DATA[game].joinedNames) return entries
    const idOf = (e: TierEntry): string | undefined =>
      e.characterId ?? find(e.sourceName)?.character.id
    const listed = new Set(entries.flatMap((e) => idOf(e) ?? []))
    return entries.flatMap((e) => {
      const halves = idOf(e) ? null : splitJoined(e.sourceName, findOwnName, listed)
      return halves ? halves.map((sourceName) => ({ ...e, sourceName })) : [e]
    })
  }
  const nameOf = new Map(chars.map((c) => [c.id, c.name]))
  const resolve = ({ sourceIcon, ...e }: TierEntry): TierEntry => {
    const found = e.characterId ? null : find(e.sourceName)
    return {
      ...e,
      characterId: e.characterId ?? found?.character.id ?? null,
      ...(found?.other ? { note: [e.sourceName] } : {}),
      // caches of earlier versions still have pictures that may not be downloaded
      ...(sourceIcon && !isBlockedImage(sourceIcon) ? { sourceIcon } : {})
    }
  }
  return {
    ...tl,
    game,
    modes: tl.modes.map((m) => {
      const onScale = m.tiers.every((tier) => tierOrdinal(game, tl.source, tier) !== null)
      const position = (tier: string): number =>
        m.tiers.includes(tier) ? m.tiers.indexOf(tier) : m.tiers.length
      const better = (a: string, b: string): boolean => {
        const [x, y] = [tierOrdinal(game, tl.source, a), tierOrdinal(game, tl.source, b)]
        return onScale && x !== null && y !== null ? x > y : position(a) < position(b)
      }
      const entries = separate(m.entries).map(resolve)
      const best = new Map<string, TierEntry>()
      for (const e of entries) {
        const kept = e.characterId && best.get(e.characterId)
        if (e.characterId && (!kept || better(e.tier, kept.tier))) best.set(e.characterId, e)
      }
      const withNote = (e: TierEntry): TierEntry => {
        const same = entries.filter(
          (o) => e.characterId && o.characterId === e.characterId && o.tier === e.tier
        )
        if (!same.some((o) => o.note)) return e
        return {
          ...e,
          note: [
            ...new Set(same.flatMap((o) => o.note ?? nameOf.get(o.characterId!) ?? o.sourceName))
          ]
        }
      }
      return {
        ...m,
        entries: entries
          .filter((e) => !e.characterId || best.get(e.characterId) === e)
          .map(withNote)
      }
    })
  }
}

/** What each list ranks for a character when it is not just the character (see `note`), over all its modes. */
export function rankedNames(tiers: TierList[], id: string): { source: string; names: string[] }[] {
  return tiers
    .map(({ source, modes }) => ({
      source,
      names: [
        ...new Set(
          modes.flatMap((m) => m.entries.flatMap((e) => (e.characterId === id && e.note) || []))
        )
      ]
    }))
    .filter(({ names }) => names.length > 0)
}

export type Rating = { tier: string; level: number; mode: string }
/** For each mode, the characters whose tier is on the scale. */
export type Ratings = { mode: string; byId: Map<string, Rating> }[]

export function ratings(tl: TierList): Ratings {
  return tl.modes.map(({ mode, entries }) => {
    const byId = new Map<string, Rating>()
    for (const { characterId, tier } of entries) {
      const level = tierOrdinal(tl.game ?? 'hsr', tl.source, tier)
      if (characterId && level !== null && !byId.has(characterId))
        byId.set(characterId, { tier, level, mode })
    }
    return { mode, byId }
  })
}

/** Rating of a character in the list as a whole: its Overall mode or, when it only has roles, the best of them. */
function overall(list: Ratings, id: string): Rating | undefined {
  const main = list.find((m) => m.mode === 'Overall')
  const rated = (main ? [main] : list).flatMap((m) => m.byId.get(id) ?? [])
  return rated.reduce<Rating | undefined>(
    (best, r) => (best && best.level >= r.level ? best : r),
    undefined
  )
}

/**
 * The two ratings of a character that can be compared: from the first mode with the same name where both
 * lists rate it. Lists without any mode in common are compared as a whole. Null when they share modes but
 * rate the character in different ones: those opinions are about different roles.
 */
export function comparable(a: Ratings, b: Ratings, id: string): [Rating, Rating] | null {
  let shared = false
  for (const m of a) {
    const other = b.find((n) => n.mode === m.mode)
    if (!other) continue
    shared = true
    const [p, q] = [m.byId.get(id), other.byId.get(id)]
    if (p && q) return [p, q]
  }
  if (shared) return null
  const [p, q] = [overall(a, id), overall(b, id)]
  return p && q ? [p, q] : null
}

/** Per disagreeing character, the compared tiers: `shown[i][j]` is the tier of list j when compared with list i. */
function gaps(tiers: TierList[]): Map<string, (string | undefined)[][]> {
  // a list on trial has no say on the others
  const all = tiers.map((t) => (t.experimental ? [] : ratings(t)))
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
  const rated = new Set(
    tiers.flatMap((t) => t.modes.flatMap((m) => m.entries.map((e) => e.characterId)))
  )
  return chars.filter((c) => !rated.has(c.id))
}

/** Row for entries whose tier is not in the mode's declared list. */
export const OTHER_TIER = 'Other'

/** Declared tiers in order, then "Other" for unknown labels; empty rows are left out. */
export function tierRows(
  mode: TierList['modes'][number]
): { tier: string; entries: TierEntry[] }[] {
  return [...mode.tiers, OTHER_TIER]
    .map((tier) => ({
      tier,
      entries: mode.entries.filter((e) =>
        tier === OTHER_TIER ? !mode.tiers.includes(e.tier) : e.tier === tier
      )
    }))
    .filter((r) => r.entries.length > 0)
}

/** Note for disagreeing characters: the tier each other list was compared with ("Beebom: B"). */
export function disagreementNotes(
  tiers: TierList[],
  current: number
): (id: string) => string | undefined {
  const apart = gaps(tiers)
  return (id) => {
    const shown = apart.get(id)?.[current]
    if (!shown) return undefined
    const parts = tiers.flatMap((t, i) =>
      shown[i] === undefined ? [] : [`${t.source}: ${shown[i]}`]
    )
    return parts.join(' · ') || undefined
  }
}
