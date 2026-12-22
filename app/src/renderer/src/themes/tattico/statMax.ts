import type { Stat } from '../../../../shared/types'

/** Full-bar value per stat field: flat numbers, or fractions (1 = 100%) for percentages. */
export const STAT_MAX: Record<string, number> = {
  hp: 5000,
  atk: 4000,
  def: 2500,
  spd: 180,
  crit_rate: 1,
  crit_dmg: 3,
  effect_hit: 1.2,
  sp_rate: 1.3,
  effect_res: 1,
  break_dmg: 3,
  heal_rate: 0.5
}
const FLAT = new Set(['hp', 'atk', 'def', 'spd'])

/** Bar length in percent (0-100), or null when the stat has no known maximum or its value is in another unit. */
export function statShare({ field, display }: Stat): number | null {
  if (!Object.hasOwn(STAT_MAX, field)) return null
  const value = parseFloat(display)
  if (Number.isNaN(value) || display.endsWith('%') === FLAT.has(field)) return null
  const share = FLAT.has(field) ? (value / STAT_MAX[field]) * 100 : value / STAT_MAX[field]
  return Math.round(Math.min(100, Math.max(0, share)) * 100) / 100
}
