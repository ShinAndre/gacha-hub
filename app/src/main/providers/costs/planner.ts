import { z } from 'zod'
import { GACHAGG } from '../../../shared/added-games'
import { addUp, type CostItem, type CostPart, type Costs } from '../../../shared/costs'
import { nameKey } from '../../../shared/names'
import type { Character } from '../../../shared/types'
import { pageData } from '../gachagg'
import { costPart } from './tables'

const Cost = z.array(z.tuple([z.string(), z.number()]))
const PlannerSchema = z.object({
  coin: z.string().optional(),
  items: z.record(z.string(), z.object({ i: z.string().optional(), n: z.string() })),
  /** books that give EXP, up to a level */
  exp: z.array(z.object({ upTo: z.number(), items: Cost.min(1) })).min(1),
  /** EXP and coins from each level to the next; -1 at the end */
  levels: z.array(z.tuple([z.number(), z.number()])).min(1),
  stages: z.array(z.object({ cap: z.number() })).min(1),
  operators: z.array(
    z.object({
      id: z.string(),
      slug: z.string(),
      name: z.string(),
      promos: z.array(z.object({ cost: Cost })).min(1),
      skills: z
        .array(z.object({ name: z.string(), type: z.string(), costs: z.record(z.string(), Cost) }))
        .min(1),
      extras: z.array(z.object({ kind: z.string(), cost: Cost }))
    })
  )
})
type Planner = z.infer<typeof PlannerSchema>

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

/** The data the planner of the site works with, at any depth of those of its page. */
function findPlanner(v: unknown): unknown {
  if (isRecord(v) && Array.isArray(v.operators) && Array.isArray(v.levels)) return v
  for (const part of Array.isArray(v) ? v : isRecord(v) ? Object.values(v) : []) {
    const found = findPlanner(part)
    if (found) return found
  }
  return undefined
}

export function readPlanner(html: string): Planner {
  for (const line of pageData(html).split('\n')) {
    if (!line.includes('"operators"')) continue
    try {
      const found = findPlanner(JSON.parse(line.slice(line.indexOf(':') + 1)))
      if (found) return PlannerSchema.parse(found)
    } catch (e) {
      throw new Error('gacha.gg: planner that cannot be read (layout changed?)', { cause: e })
    }
  }
  throw new Error('gacha.gg: no planner on the page (layout changed?)')
}

/** Names for what the planner calls its kinds. */
const KINDS: Record<string, string> = {
  passive: 'Passive',
  stat: 'Stat bonuses',
  Talent: 'Talents',
  Attribute: 'Attributes'
}

const itemsWith =
  (planner: Planner) =>
  (costs: [string, number][][]): CostItem[] =>
    addUp(
      costs.map((c) =>
        c.map(([key, count]): CostItem => {
          const known = planner.items[key]
          if (!known) throw new Error(`gacha.gg: unknown item ${key} (format changed?)`)
          return { name: known.n, count, ...(known.i ? { icon: GACHAGG + known.i } : {}) }
        })
      )
    ).filter((i) => i.count > 0)

/** Levels, the same for everybody. */
function levelsOf(planner: Planner): Pick<Costs, 'goal' | 'parts' | 'notes'> {
  const coin = planner.coin ?? 'item_gold'
  const cap = planner.stages.at(-1)!.cap
  const steps = planner.levels.slice(0, cap - 1)
  if (steps.length !== cap - 1 || steps.some(([exp]) => exp <= 0))
    throw new Error('gacha.gg: levels without their EXP (format changed?)')
  // each kind of book works up to a level: what one leaves over is lost there
  const books = new Map<string, { size: number; exp: number }>()
  steps.forEach(([exp], i) => {
    const range = planner.exp.find((r) => i + 1 < r.upTo) ?? planner.exp.at(-1)!
    const [book, size] = range.items.reduce((a, b) => (b[1] > a[1] ? b : a))
    const known = books.get(book)
    books.set(book, { size, exp: (known?.exp ?? 0) + exp })
  })
  const total = steps.reduce((n, [exp]) => n + exp, 0)
  return {
    goal: `level ${cap}, with every skill`,
    parts: [
      costPart(
        'Levels',
        itemsWith(planner)([
          [...books].map(([book, { size, exp }]): [string, number] => [
            book,
            Math.ceil(exp / size)
          ]),
          [[coin, steps.reduce((n, [, coins]) => n + coins, 0)]]
        ])
      )
    ],
    notes: [
      `The levels need ${total.toLocaleString('en-US')} EXP, counted here in the largest books: smaller ones do as well.`
    ]
  }
}

/** Not found: the planner does not have the character (yet), and only the levels are given. */
export function parsePlanner(
  html: string,
  { id, name }: Pick<Character, 'id' | 'name'>
): Pick<Costs, 'goal' | 'parts' | 'notes'> & { found: boolean } {
  const planner = readPlanner(html)
  const levels = levelsOf(planner)
  const operator =
    // the main character has an id for each look, and one of its own there
    planner.operators.find((o) => o.id === id || o.slug === id) ??
    planner.operators.find((o) => nameKey(o.name) === nameKey(name))
  if (!operator) return { ...levels, found: false }
  const items = itemsWith(planner)
  const kinds = new Map<string, [string, number][][]>()
  for (const { kind, cost } of operator.extras) {
    const name = KINDS[kind] ?? kind
    kinds.set(name, [...(kinds.get(name) ?? []), cost])
  }
  return {
    ...levels,
    found: true,
    parts: [
      ...levels.parts,
      costPart('Promotions', items(operator.promos.map((p) => p.cost))),
      ...operator.skills.map((s): CostPart =>
        costPart(`${s.type}: ${s.name}`, items(Object.values(s.costs)))
      ),
      ...[...kinds].map(([name, costs]) => costPart(name, items(costs)))
    ]
  }
}
