import type { CostPart } from '../../../shared/costs'
import type { Character } from '../../../shared/types'
import { clean } from '../tier-label'
import { costPart, toCount } from './tables'

/** The czn-wiki project: a page written from the files of the game, with a table for the levels and one for the last two. */
export const CZN_LEVELS =
  'https://raw.githubusercontent.com/workingyuanyuan/czn-wiki/HEAD/src/content/docs/systems/growth.md'

/**
 * Units to use the Battle Memories, for each 10 EXP. The developers told the totals to level 60 in their note of 21
 * November 2025: 216,000 for the 720,000 EXP of a combatant and 103,800 for the 346,000 of a partner, the same rate.
 */
const UNITS_FOR_10_EXP = 3

/** The lines of the table under a heading of the page, as cells. */
function table(page: string, heading: string): string[][] {
  const from = page.split('\n').findIndex((l) => l.trim() === heading)
  if (from < 0) return []
  const rows: string[][] = []
  for (const line of page.split('\n').slice(from + 1)) {
    if (/^#/.test(line)) break
    if (line.startsWith('|')) rows.push(line.split('|').slice(1, -1).map(clean))
  }
  return rows
}

/** EXP and Units to the last level of a combatant. The levels opened by Sortie are in a table of their own. */
export function parseCznLevels(page: string): { level: number; part: CostPart } {
  const [head = [], ...rows] = table(page, '## EXP required')
  const more = table(page, '### Unconscious Awakening')
  const total = (of: string[][]): string[] => of.find((r) => r[0] === 'Total') ?? []
  const column = head.indexOf('Combatant')
  const whole = total(more)
  const last = /→ (\d+)$/
  const [level, exp] = whole.length
    ? [last.exec(whole[1])?.[1], whole[2]]
    : [last.exec(rows.filter((r) => last.test(r[0])).at(-1)?.[0] ?? '')?.[1], total(rows)[column]]
  if (column < 0 || !level || !/\d/.test(exp ?? ''))
    throw new Error('czn-wiki: no EXP of the levels (layout changed?)')
  const count = toCount(exp)
  return {
    level: Number(level),
    part: costPart('Levels', [
      { name: 'EXP', count },
      { name: 'Unit', count: Math.ceil((count * UNITS_FOR_10_EXP) / 10) }
    ])
  }
}

/** Who has the same stones: the nodes take the same amounts of everybody, in the stones of their element. */
export const sameStones = (c: Character, all: Character[]): Character[] =>
  all.filter((o) => o.id !== c.id && o.element !== undefined && o.element === c.element)
