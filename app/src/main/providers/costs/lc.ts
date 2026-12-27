import type { CostPart } from '../../../shared/costs'
import { costPart } from './tables'

/** Where a person can check the numbers: the app does not read it. */
export const LC_COSTS = 'https://limbuscompany.wiki.gg/wiki/Identity_Training_Tickets'

/**
 * Levels and Upties of an identity: they are the same for everybody of its rarity. No source that programs may read has
 * them, so they are written here; the game only changes them when it raises the highest level.
 */
const LEVEL = 65
const EXP = 300_589
const AS_OF = 'December 2026'
/** Thread and Egoshards from Uptie 1 to 4, by rarity. */
const UPTIE: Record<number, [thread: number, egoshards: number]> = {
  1: [50, 20],
  2: [150, 30],
  3: [250, 50]
}

export function lcCosts(rarity: number): { goal: string; parts: CostPart[]; notes: string[] } {
  const [thread, egoshards] = UPTIE[rarity] ?? UPTIE[3]
  return {
    goal: `level ${LEVEL}, Uptie 4`,
    parts: [
      costPart('Levels', [{ name: 'Identity EXP', count: EXP }]),
      costPart('Uptie', [
        { name: 'Thread', count: thread },
        { name: 'Egoshards', count: egoshards }
      ])
    ],
    notes: [
      'The Egoshards are those of its own Sinner.',
      'Identity Training Tickets give the EXP: IV is worth 3,000.',
      `The highest level is that of ${AS_OF}: a later season may have raised it.`
    ]
  }
}
