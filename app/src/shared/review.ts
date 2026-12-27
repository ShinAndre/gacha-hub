import { ratings, type Ratings } from './tiers'
import type { TierList } from './types'

/** A character whose place in a calculated list is far from the one of the published lists. */
export interface Stray {
  id: string
  name: string
  mode: string
  tier: string
  /** the tier each published list gives it */
  others: { source: string; tier: string }[]
  /** 1 is from one end of the role to the other; above 0 it is higher here */
  gap: number
}
export interface Review {
  mode: string
  /** pairs of characters both put in the same order, among those the published lists tell apart: 1 is all of them */
  agreement: number
  compared: number
  strays: Stray[]
}

/** Half of the role apart: neither how the tiers are cut nor taste explains it. */
const FAR = 0.45
/** With fewer characters in common the places say nothing. */
const ENOUGH = 8

/** The level of a character in a list: in the mode of the same name, or the best it has. */
function levelOf(list: Ratings, mode: string, id: string): { level: number; tier: string } | null {
  const same = list.find((m) => m.mode === mode)?.byId.get(id)
  const main = list.find((m) => m.mode === 'Overall')?.byId.get(id)
  const all = list.flatMap((m) => m.byId.get(id) ?? [])
  return same ?? main ?? all.sort((a, b) => b.level - a.level)[0] ?? null
}

/** Where each value stands from 0 to 1; equal ones stand together. */
function places(values: number[]): number[] {
  return values.map((v) => {
    const below = values.filter((o) => o < v).length
    const same = values.filter((o) => o === v).length
    return values.length > 1 ? (below + (same - 1) / 2) / (values.length - 1) : 0.5
  })
}

/** Sets a calculated list against the published ones, to find what may be a mistake of the calculation. */
export function reviewOf(list: TierList, published: TierList[]): Review[] {
  const lists = published
    .filter((t) => !t.experimental)
    .map((t) => ({ source: t.source, rated: ratings(t) }))
  return list.modes.flatMap(({ mode, tiers, entries }) => {
    const known = entries.flatMap((e, i) => {
      if (!e.characterId) return []
      const given = lists.map((l) => levelOf(l.rated, mode, e.characterId!))
      return given.some(Boolean) ? [{ e, given, own: -i }] : []
    })
    if (known.length < ENOUGH) return []
    // each list among the characters it has, then the middle of them
    const theirs = known.map(() => [] as number[])
    lists.forEach((_, l) => {
      const has = known.flatMap((k, i) => (k.given[l] ? [i] : []))
      places(has.map((i) => known[i].given[l]!.level)).forEach((p, n) => theirs[has[n]].push(p))
    })
    const other = theirs.map((p) => p.reduce((a, b) => a + b, 0) / p.length)
    const own = places(known.map((k) => k.own))
    let right = 0
    let pairs = 0
    for (let i = 0; i < known.length; i++)
      for (let j = i + 1; j < known.length; j++) {
        if (Math.abs(other[i] - other[j]) < 1e-9) continue
        pairs++
        if (other[i] > other[j] === own[i] > own[j]) right++
      }
    const strays = known
      .map(({ e, given }, i): Stray => ({
        id: e.characterId!,
        name: e.sourceName,
        mode,
        tier: e.tier,
        others: lists.flatMap((l, n) =>
          given[n] ? [{ source: l.source, tier: given[n].tier }] : []
        ),
        gap: own[i] - other[i]
      }))
      .filter((s) => Math.abs(s.gap) >= FAR && tiers.includes(s.tier))
      .sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap))
    return [{ mode, agreement: pairs ? right / pairs : 1, compared: known.length, strays }]
  })
}
