import type { Squad, SquadStep, SquadUnit } from './guides'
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

/** What is read from the screen; null where nothing sure was read. */
export interface Reading {
  kills: number | null
  total: number | null
  dp: number | null
}

export interface Progress {
  /** the step to do, or to wait for; as many as the steps when all are done */
  at: number
  /** its conditions are met */
  ready: boolean
  kills: number
  dp: number | null
}

export const START: Progress = { at: 0, ready: false, kills: 0, dp: null }

/** Points spent at once from here on are a deployment. */
const SPENT = 3
/** Points given back by a retreat: half of what the operator cost. Several enemies defeated together may give fewer. */
const REFUND = 5

const isReady = (step: SquadStep | undefined, kills: number, dp: number | null): boolean =>
  step !== undefined &&
  (step.kills ?? 0) <= kills &&
  // unread points do not hold a step back
  (step.dp === undefined || dp === null || step.dp <= dp)

const at = (steps: SquadStep[], index: number, kills: number, dp: number | null): Progress => ({
  at: index,
  ready: isReady(steps[index], kills, dp),
  kills,
  dp
})

/** Moves on when the points say that the step was done. Skills leave no trace: the key does, or the next step reached. */
export function follow(steps: SquadStep[], p: Progress, r: Reading): Progress {
  const kills = r.kills ?? p.kills
  // the counter never goes back: the stage was started again
  if (kills < p.kills) return at(steps, 0, kills, r.dp)
  const step = steps[p.at]
  const change = r.dp !== null && p.dp !== null ? r.dp - p.dp : 0
  const done =
    p.ready &&
    ((step?.do === 'deploy' && change <= -SPENT) || (step?.do === 'retreat' && change >= REFUND))
  let next = done ? p.at + 1 : p.at
  // a skill is not held on screen once a later step has been reached by newly defeated enemies
  if (!done && p.ready && step?.do === 'skill' && kills > p.kills) {
    const later = steps.findIndex((s, i) => i > p.at && s.kills !== undefined)
    if (later > 0 && (steps[later].kills ?? 0) <= kills) next = p.at + 1
  }
  return at(steps, next, kills, r.dp ?? p.dp)
}

/** The key that corrects it by hand. */
export const moveBy = (steps: SquadStep[], p: Progress, by: 1 | -1): Progress =>
  at(steps, Math.min(steps.length, Math.max(0, p.at + by)), p.kills, p.dp)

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
