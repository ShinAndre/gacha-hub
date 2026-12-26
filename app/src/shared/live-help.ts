import type { Squad, SquadUnit } from './guides'
import type { Character } from './types'

/** The help shown over Arknights while a stage is played: which squad to follow and which step is next. */

export interface FittedSquad {
  squad: Squad
  /** who plays each part, by the name the steps use; undefined when nobody of the team can */
  cast: Map<string, { character?: Character; swap: boolean }>
  /** parts played by somebody else of the same class */
  swaps: number
  /** parts nobody can play */
  missing: number
}

/** Gives every part of a squad to an operator of the team: the one named, or else one of the same class. */
export function fitSquad(
  squad: Squad,
  team: Character[],
  characterOf: (written: string) => Character | undefined
): FittedSquad {
  const free = new Map(team.map((c) => [c.id, c]))
  const cast: FittedSquad['cast'] = new Map()
  const take = (name: string, units: SquadUnit[]): boolean => {
    const found = units.map((u) => characterOf(u.name)).find((c) => c && free.has(c.id))
    if (!found) return false
    free.delete(found.id)
    // the steps may name the group or the operator
    for (const n of [
      name,
      ...units.filter((u) => characterOf(u.name) === found).map((u) => u.name)
    ])
      cast.set(n, { character: found, swap: false })
    return true
  }
  const parts = [
    ...squad.operators.map((u) => ({ name: u.name, units: [u] })),
    ...squad.choices.map((units, i) => ({ name: squad.groupNames?.[i] ?? units[0].name, units }))
  ]
  // whoever is named comes first, so that a substitute never takes the place of the right operator
  const left = parts.filter((p) => !take(p.name, p.units))
  let swaps = 0
  for (const { name, units } of left) {
    const classes = units.map((u) => characterOf(u.name)?.path).filter(Boolean)
    const other = [...free.values()]
      .filter((c) => classes.includes(c.path))
      .sort((a, b) => b.rarity - a.rarity)[0]
    if (other) {
      free.delete(other.id)
      swaps++
    }
    cast.set(name, { character: other, swap: Boolean(other) })
  }
  return { squad, cast, swaps, missing: left.length - swaps }
}

/** The squads this team can follow best, first. The order of the list, the most trusted first, settles ties. */
export function rankSquads(
  squads: Squad[],
  team: Character[],
  characterOf: (written: string) => Character | undefined
): FittedSquad[] {
  return squads
    .map((s) => fitSquad(s, team, characterOf))
    .sort((a, b) => a.missing - b.missing || a.swaps - b.swaps)
}

/** More than this part of a squad missing or replaced: its steps say little about this team. */
export const isUseful = (f: FittedSquad): boolean => {
  const parts = f.squad.operators.length + f.squad.choices.length
  return parts > 0 && f.missing + f.swaps / 2 <= parts / 3
}

/** Clears with one or two operators are for the strongest accounts, and levels are not known: only a choice by hand. */
const SMALLEST = 4
export const isForEverybody = (f: FittedSquad): boolean =>
  isUseful(f) && f.squad.operators.length + f.squad.choices.length >= SMALLEST

/** What is read from the screen; null where nothing sure was read. */
export interface Reading {
  kills: number | null
  total: number | null
  dp: number | null
}

/**
 * Lets a number through only when it was read twice in a row, and only when it can be true: a digit misread once must not
 * move the steps.
 */
export function createSteady(): (r: Reading) => Reading {
  let last: Reading = { kills: null, total: null, dp: null }
  return (r) => {
    const possible =
      r.kills !== null && r.total !== null && r.kills <= r.total
        ? r
        : { ...r, kills: null, total: null }
    const same = possible.kills === last.kills && possible.total === last.total
    // points grow while they are read: one more is the same number
    const near = possible.dp !== null && last.dp !== null && Math.abs(possible.dp - last.dp) <= 1
    last = possible
    return {
      kills: same ? possible.kills : null,
      total: same ? possible.total : null,
      dp: near ? possible.dp : null
    }
  }
}
