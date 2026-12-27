import type { BenchKind, BenchLevel, BenchSlot, BenchStat, BenchTotal } from '../../../shared/bench'

/** Stats as the page writes them; those that are a share are shown with %. */
export const STAT_NAMES: Record<BenchStat, string> = {
  atkP: 'ATK',
  atk: 'ATK',
  hpP: 'HP',
  hp: 'HP',
  defP: 'DEF',
  def: 'DEF',
  spdP: 'SPD',
  spd: 'SPD',
  cr: 'CRIT Rate',
  cd: 'CRIT DMG',
  be: 'Break Effect',
  ehr: 'Effect Hit Rate',
  res: 'Effect RES',
  err: 'Energy Regeneration',
  heal: 'Outgoing Healing',
  dmg: 'DMG',
  pen: 'RES PEN',
  shred: 'DEF ignored',
  vuln: 'DMG taken by the enemy',
  final: 'Final DMG',
  elation: 'Elation',
  merry: 'Merrymake',
  multi: 'DMG multiplier',
  points: 'Punchline and Certified Banger counted'
}
const FLAT: BenchStat[] = ['atk', 'hp', 'def', 'spd']
export const isFlat = (stat: BenchStat): boolean => FLAT.includes(stat)

export const TOTAL_NAMES: Record<BenchTotal, string> = {
  hp: 'HP',
  atk: 'ATK',
  def: 'DEF',
  spd: 'SPD',
  cr: 'CRIT Rate',
  cd: 'CRIT DMG',
  be: 'Break Effect',
  ehr: 'Effect Hit Rate',
  res: 'Effect RES',
  energy: 'Max Energy',
  elation: 'Elation'
}
export const KIND_NAMES: Record<BenchKind, string> = {
  basic: 'Basic ATK',
  skill: 'Skill',
  ult: 'Ultimate',
  talent: 'Talent',
  follow: 'Follow-up ATK',
  memo: 'memosprite',
  dot: 'DoT',
  extra: 'Additional DMG',
  break: 'Break DMG',
  elation: 'Elation DMG'
}
export const LEVEL_NAMES: Record<BenchLevel, string> = {
  basic: 'Basic ATK',
  skill: 'Skill',
  ult: 'Ultimate',
  talent: 'Talent',
  memo: 'Memosprite',
  elation: 'Elation Skill'
}
export const SLOT_NAMES: Record<BenchSlot, string> = {
  head: 'Head',
  hands: 'Hands',
  body: 'Body',
  feet: 'Feet',
  sphere: 'Planar Sphere',
  rope: 'Link Rope'
}

const FIELDS: Record<string, string> = {
  HPDelta: 'HP',
  HPAddedRatio: 'HP %',
  AttackDelta: 'ATK',
  AttackAddedRatio: 'ATK %',
  DefenceDelta: 'DEF',
  DefenceAddedRatio: 'DEF %',
  SpeedDelta: 'SPD',
  CriticalChanceBase: 'CRIT Rate',
  CriticalDamageBase: 'CRIT DMG',
  BreakDamageAddedRatioBase: 'Break Effect',
  StatusProbabilityBase: 'Effect Hit Rate',
  StatusResistanceBase: 'Effect RES',
  SPRatioBase: 'Energy Regeneration',
  HealRatioBase: 'Outgoing Healing'
}
export const elementName = (element: string): string =>
  element === 'Thunder' ? 'Lightning' : element
export const fieldName = (field: string): string =>
  FIELDS[field] ?? `${elementName(field.replace('AddedRatio', ''))} DMG`

export const whole = (n: number): string => Math.round(n).toLocaleString('en-US')
export const share = (n: number): string => `${(n * 100).toFixed(1)}%`
/** Cut and not rounded, as the game does. */
export const statValue = (stat: BenchTotal | 'dmg', n: number): string =>
  stat === 'spd'
    ? (Math.floor(n * 10 + 1e-6) / 10).toFixed(1)
    : stat === 'hp' || stat === 'atk' || stat === 'def' || stat === 'energy'
      ? whole(Math.floor(n + 1e-6))
      : share(Math.floor(n * 1000 + 1e-6) / 1000)
/** "+12%", with no more digits than needed. */
export const added = (stat: BenchStat, n: number): string =>
  isFlat(stat) ? `+${Number(n.toFixed(1))}` : `+${Number((n * 100).toFixed(1))}%`
/** How much more or less than the other build; nothing when they are the same. */
export const against = (a: number, b: number): string => {
  const more = b > 0 ? a / b - 1 : 0
  return Math.abs(more) < 0.0005 ? '' : `${more > 0 ? '+' : '−'}${share(Math.abs(more))}`
}
