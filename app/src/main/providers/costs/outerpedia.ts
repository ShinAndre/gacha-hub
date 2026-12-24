import { z } from 'zod'
import { addUp, type CostItem, type Costs } from '../../../shared/costs'
import { pageData } from '../gachagg'
import { costPart, toCount } from './tables'

/** An element in the data of the page: ["$", tag, key, props]. */
type Props = Record<string, unknown>
const propsOf = (v: unknown): Props | null =>
  Array.isArray(v) && v[0] === '$' && v.length === 4 ? ((v[3] as Props | null) ?? {}) : null

/** Tables of a page made with Next.js, whose text is only in its data: for each row, the pieces of text of each cell. */
export function dataTables(html: string): string[][][][] {
  const rows = new Map<string, unknown>()
  for (const line of pageData(html).split('\n')) {
    const m = /^([0-9a-f]+):([[{"].*)$/.exec(line)
    if (!m) continue
    try {
      rows.set(m[1], JSON.parse(m[2]))
    } catch {
      // a text with more lines
    }
  }
  /** What is drawn inside an element: "$L5c" stands for another line. */
  const inside = (v: unknown, depth: number, seen: (v: unknown, depth: number) => void): void => {
    if (depth > 60) throw new Error('Outerpedia: data nested too deep')
    if (typeof v === 'string') {
      const other = /^\$L?([0-9a-f]+)$/.exec(v)?.[1]
      if (other) {
        if (rows.has(other)) inside(rows.get(other), depth + 1, seen)
      } else if (!v.startsWith('$')) seen(v, depth)
    } else if (typeof v === 'number' || propsOf(v)) seen(v, depth)
    else if (Array.isArray(v)) for (const part of v) inside(part, depth + 1, seen)
  }
  const texts = (v: unknown, depth: number): string[] => {
    const out: string[] = []
    inside(v, depth, (part, at) => {
      const props = propsOf(part)
      if (props) out.push(...texts(props.children, at + 1))
      else if (String(part).trim()) out.push(String(part).trim())
    })
    return out
  }
  const all = (v: unknown, tags: string[], depth: number): unknown[] => {
    const out: unknown[] = []
    inside(v, depth, (part, at) => {
      const props = propsOf(part)
      if (!props) return
      if (tags.includes((part as unknown[])[1] as string)) out.push(props.children)
      else out.push(...all(props.children, tags, at + 1))
    })
    return out
  }
  const tables: unknown[] = []
  const find = (v: unknown): void => {
    const props = propsOf(v)
    if (props && (v as unknown[])[1] === 'table') tables.push(props.children)
    else if (props) Object.values(props).forEach(find)
    else if (Array.isArray(v)) v.forEach(find)
    else if (typeof v === 'object' && v !== null) Object.values(v).forEach(find)
  }
  rows.forEach(find)
  return tables.map((t) =>
    all(t, ['tr'], 0).map((row) => all(row, ['td', 'th'], 0).map((cell) => texts(cell, 0)))
  )
}

/** "Basic Skill Manual", "×", "3", "250,000": a thing with its amount, or an amount of Gold alone. */
function itemsOf(cell: string[]): CostItem[] {
  const out: CostItem[] = []
  for (let i = 0; i < cell.length; i++) {
    if (cell[i + 1] === '×') {
      out.push({ name: cell[i], count: toCount(cell[i + 2] ?? '') })
      i += 2
    } else if (/^[\d,]+$/.test(cell[i])) out.push({ name: 'Gold', count: toCount(cell[i]) })
    else if (cell[i] !== '—')
      throw new Error(`Outerpedia: "${cell[i]}" is no cost (layout changed?)`)
  }
  return out
}

function expTo(json: string, level: number): number {
  const all = z.array(z.number()).safeParse(JSON.parse(json))
  const exp = all.data?.[level]
  // none at the first level, and more at each one
  if (
    !all.data ||
    !exp ||
    all.data[1] !== 0 ||
    all.data.some((n, i) => i > 1 && n <= all.data[i - 1])
  )
    throw new Error('Outerpedia: EXP of the levels that cannot be read (format changed?)')
  return exp
}

/** Each hero has three skills and a chain passive. */
const SKILLS = 4

/** The guide on the growth of the heroes: what depends on the hero is only its rarity. */
export function parseOuterpediaCosts(
  html: string,
  rarity: number,
  /** EXP from the first level to each other, from the files of the game */
  exp: string
): Pick<Costs, 'goal' | 'parts' | 'notes'> {
  const tables = dataTables(html)
  const table = (first: string): string[][][] => {
    const found = tables.find((t) => t[0]?.[0]?.join(' ') === first)
    if (!found) throw new Error(`Outerpedia: no table "${first}" (layout changed?)`)
    return found
  }
  /** The column of the rarity, all its rows added up. */
  const ofRarity = (rows: string[][][]): CostItem[] => {
    const column = rows[0].findIndex((c) => c[0] === String(rarity))
    if (column < 1) throw new Error(`Outerpedia: no costs for ${rarity} stars`)
    return addUp(rows.slice(1).map((r) => itemsOf(r[column])))
  }
  const breaks = table('Lv. range')
  const cap = /(\d+)$/.exec(breaks.at(-1)![0].join(''))?.[1]
  const own = tables.find((t) => t[0]?.[0]?.[0] === 'Lv.' && t[1]?.[1]?.join(' ').includes('Stone'))
  const gifts =
    table('Node').length &&
    tables.flatMap((t) => t).find((r) => /^All three trees/.test(r[0]?.[0] ?? ''))
  if (!cap || !own || !gifts) throw new Error('Outerpedia: costs missing (layout changed?)')
  return {
    goal: `level ${cap}, with every skill`,
    parts: [
      costPart('Levels', [{ name: 'EXP', count: expTo(exp, Number(cap)) }]),
      costPart('Limit Break', ofRarity(breaks)),
      costPart(
        'Skills',
        ofRarity(table('Upgrade Level')).map((i) => ({ ...i, count: i.count * SKILLS }))
      ),
      costPart('Personal Gift', itemsOf(gifts[1] ?? [])),
      costPart(
        'Exclusive Equipment to +10',
        addUp(own.slice(1).map((r) => [...itemsOf(r[1]), ...itemsOf(r[2])]))
      )
    ],
    notes: ['Transcendence is paid with pieces of the hero, and is not counted.']
  }
}
