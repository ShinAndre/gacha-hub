import type { CostPart } from '../../../shared/costs'
import type { Character } from '../../../shared/types'
import { loadPage } from '../load-page'
import { clean } from '../tier-label'
import { costPart, toCount } from './tables'

/** GachaData: a table with a line for each level, from the files of the game. */
export const CZN_LEVELS = 'https://gacha-data.com/chaos-zero-nightmare/exp_curve/'

/**
 * Units to use the Battle Memories, for each 10 EXP. The developers told the totals to level 60 in their note of 21
 * November 2025: 216,000 for the 720,000 EXP of a combatant and 103,800 for the 346,000 of a partner, the same rate.
 */
const UNITS_FOR_10_EXP = 3

/** EXP and Units to the last level of a combatant. The first lines say what the columns are; the partners stop before. */
export function parseCznLevels(html: string): { level: number; part: CostPart } {
  const $ = loadPage(html)
  const [head, ...rows] = $('table')
    .first()
    .find('tr')
    .toArray()
    .map((tr) =>
      $(tr)
        .find('th, td')
        .toArray()
        .map((c) => clean($(c).text()))
    )
  const column = (head ?? []).indexOf('Combatant total')
  const last = rows.filter((r) => /\d/.test(r[column] ?? '')).at(-1)
  if (column < 0 || !last) throw new Error('GachaData: no EXP of the levels (layout changed?)')
  const exp = toCount(last[column])
  // a line is the step from that level to the next
  return {
    level: toCount(last[0]) + 1,
    part: costPart('Levels', [
      { name: 'EXP', count: exp },
      { name: 'Unit', count: Math.ceil((exp * UNITS_FOR_10_EXP) / 10) }
    ])
  }
}

/** Who has the same stones: the nodes take the same amounts of everybody, in the stones of their element. */
export const sameStones = (c: Character, all: Character[]): Character[] =>
  all.filter((o) => o.id !== c.id && o.element !== undefined && o.element === c.element)
