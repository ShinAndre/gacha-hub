import type { FieldEvent } from './field'
import type { SquadStep } from './guides'
import type { CardState } from './read-cards'

/** Which step of a squad is next, from what is seen on the field. */

export interface Plan {
  steps: SquadStep[]
  /** who does each step; undefined when nobody of the team can */
  who: (string | undefined)[]
}

export interface Progress {
  done: ReadonlySet<number>
  /** looks a skill has been waiting for, once its moment came */
  shown: number
}
export const BEGIN: Progress = { done: new Set(), shown: 0 }

export interface Seen {
  kills: number
  dp: number | null
  hand: ReadonlyMap<string, { state: CardState }>
  out: ReadonlySet<string>
}

/** Using a skill is not seen: after this many looks, twice a second, the next step is shown. */
const SKILL_SHOWN = 14

/** The first step left, or as many as the steps when all are done. */
export function nextStep(plan: Plan, p: Progress): number {
  const i = plan.steps.findIndex((_, i) => !p.done.has(i))
  return i < 0 ? plan.steps.length : i
}

/** What a step is still waiting for. */
export function waitsFor(
  plan: Plan,
  i: number,
  s: Seen
): { kills?: number; dp?: number; card?: CardState } {
  const step = plan.steps[i]
  const card = step?.do === 'deploy' ? s.hand.get(plan.who[i] ?? '')?.state : undefined
  return {
    ...(step?.kills !== undefined && step.kills > s.kills ? { kills: step.kills } : {}),
    ...(step?.dp !== undefined && s.dp !== null && step.dp > s.dp ? { dp: step.dp } : {}),
    ...(card && card !== 'ready' ? { card } : {})
  }
}
export const isReady = (plan: Plan, i: number, s: Seen): boolean =>
  i < plan.steps.length && Object.keys(waitsFor(plan, i, s)).length === 0

export function advance(plan: Plan, p: Progress, s: Seen, events: FieldEvent[]): Progress {
  const done = new Set(p.done)
  const isOf = (i: number, id: string, what: SquadStep['do']): boolean =>
    plan.who[i] === id && plan.steps[i].do === what
  // a step nobody can do holds nothing back
  plan.steps.forEach((step, i) => {
    if (step.name && !plan.who[i]) done.add(i)
  })
  for (const { id, what } of events) {
    if (what === 'deployed') {
      const i = plan.steps.findIndex((_, i) => !done.has(i) && isOf(i, id, 'deploy'))
      if (i < 0) continue
      done.add(i)
      // the skills before it are past; whoever was skipped is still to come
      for (let j = 0; j < i; j++) if (plan.steps[j].do === 'skill') done.add(j)
      continue
    }
    const retreat = plan.steps.findIndex((_, i) => !done.has(i) && isOf(i, id, 'retreat'))
    if (retreat >= 0 && (plan.steps[retreat].kills ?? 0) <= s.kills) {
      done.add(retreat)
      for (let j = 0; j < retreat; j++) if (plan.steps[j].do === 'skill') done.add(j)
      continue
    }
    // it fell, or left before its time: it has to come back
    const deployed = plan.steps.findLastIndex((_, i) => done.has(i) && isOf(i, id, 'deploy'))
    if (deployed >= 0) done.delete(deployed)
  }
  const at = nextStep({ ...plan }, { ...p, done })
  const same = at === nextStep(plan, p)
  const waiting = plan.steps[at]?.do === 'skill' && isReady(plan, at, s)
  const shown = waiting ? (same ? p.shown : 0) + 1 : 0
  if (shown > SKILL_SHOWN) {
    done.add(at)
    return { done, shown: 0 }
  }
  return { done, shown }
}

/** The keys that correct it by hand. */
export function moveBy(plan: Plan, p: Progress, by: 1 | -1): Progress {
  const at = nextStep(plan, p)
  const done = new Set(p.done)
  if (by === 1 && at < plan.steps.length) done.add(at)
  if (by === -1) {
    const last = plan.steps.findLastIndex(
      (_, i) => i < at && done.has(i) && (plan.who[i] || !plan.steps[i].name)
    )
    if (last >= 0) done.delete(last)
  }
  return { done, shown: 0 }
}

/** More operators than this on the field that the squad does not have: it is no longer being followed. */
const STRANGERS = 2
export const isFollowed = (plan: Plan, out: ReadonlySet<string>): boolean =>
  [...out].filter((id) => !plan.who.includes(id)).length <= STRANGERS
