import { EMPTY_FIELD, look, type Field, type FieldEvent, type Row } from './field'
import type { Reading } from './live-help'
import { advance, BEGIN, nextStep, type Plan, type Progress } from './live-plan'

/** All that is known of the stage being played, from one look at the screen to the next. */

type Tile = [number, number]
export interface Match {
  /** goes up when a stage begins, also when it is started again */
  round: number
  kills: number
  total: number | null
  dp: number | null
  field: Field
  plan: Plan | null
  progress: Progress
  /** where each operator was told to go: where they really are is not seen */
  placed: ReadonlyMap<string, Tile>
}

export const NEW_MATCH: Match = {
  round: 0,
  kills: 0,
  total: null,
  dp: null,
  field: EMPTY_FIELD,
  plan: null,
  progress: BEGIN,
  placed: new Map()
}

export const beginAgain = (m: Match): Match => ({ ...NEW_MATCH, round: m.round + 1 })

/** `advised`: who was told to go where when no squad is followed. */
export function lookAt(
  before: Match,
  reading: Reading,
  row: Row,
  advised?: { id: string; at?: Tile } | null
): Match {
  const { kills, total } = reading
  // the counter never goes back, and the enemies of a stage are always as many
  const again =
    (kills !== null && kills < before.kills) ||
    (total !== null && before.total !== null && total !== before.total)
  const m = again ? beginAgain(before) : before
  const dp = reading.dp ?? m.dp
  const { field, events } = look(m.field, row, reading.dp)
  const now = { ...m, kills: kills ?? m.kills, total: total ?? m.total, dp, field }
  const placed = new Map(m.placed)
  let progress = m.progress
  const step = (list: FieldEvent[]): void => {
    if (now.plan)
      progress = advance(
        now.plan,
        progress,
        { kills: now.kills, dp, hand: field.hand, out: field.out },
        list
      )
  }
  for (const e of events) {
    if (e.what === 'left') placed.delete(e.id)
    else {
      const { plan } = now
      const planned = plan?.steps.find(
        (s, i) => !progress.done.has(i) && s.do === 'deploy' && plan.who[i] === e.id
      )
      const at = planned?.at ?? (advised?.id === e.id ? advised.at : undefined)
      if (at) placed.set(e.id, at)
    }
    step([e])
  }
  if (events.length === 0) step([])
  return { ...now, progress, placed }
}

/** Follows a squad from here on. What was already done of it is not asked again. */
export function follow(m: Match, plan: Plan): Match {
  const done = new Set<number>()
  for (const id of m.field.out) {
    const i = plan.steps.findIndex((s, i) => s.do === 'deploy' && plan.who[i] === id)
    if (i >= 0) done.add(i)
  }
  return { ...m, plan, progress: { done, shown: 0 } }
}

export const isOver = (m: Match): boolean =>
  m.plan !== null && nextStep(m.plan, m.progress) >= m.plan.steps.length
