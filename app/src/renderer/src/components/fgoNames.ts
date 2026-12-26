import type { FgoCard, FgoEffect, FgoPlay, FgoTeam } from '../../../shared/fgo-bench'
import { share } from './benchNames'

export const CARD_NAMES: Record<FgoCard, string> = {
  buster: 'Buster',
  arts: 'Arts',
  quick: 'Quick',
  extra: 'Extra Attack'
}
export const PLAY_NAMES: Record<FgoPlay, string> = {
  np: 'Noble Phantasm',
  buster: 'Buster',
  arts: 'Arts',
  quick: 'Quick',
  other: 'Card of another Servant'
}
export const TEAM_NAMES: Record<FgoTeam, string> = {
  atk: 'ATK',
  buster: 'Buster',
  arts: 'Arts',
  quick: 'Quick',
  np: 'NP damage',
  crit: 'Critical damage',
  power: 'Special damage',
  gain: 'NP gain',
  def: 'Enemy DEF down',
  charge: 'NP charge'
}

/** "alterEgo" as "Alter Ego", "alignmentGood" as "Good", "buffBurn" as "Burn state". */
export function traitName(name: string): string {
  if (name === 'lowRarity') return '1★ or 2★'
  const state = name.startsWith('buff')
  const words = name
    .replace(/^(class|attribute|alignment|gender|field|buff)(?=[A-Z])/, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
  return words.charAt(0).toUpperCase() + words.slice(1) + (state ? ' state' : '')
}

const signed = (n: number): string => `${n < 0 ? '−' : '+'}${share(Math.abs(n)).replace('.0', '')}`

/** What an effect gives, in a few words. */
export function gives(e: FgoEffect, value: number): string {
  const cards = e.cards?.map((c) => CARD_NAMES[c]).join(', ')
  const only = `${cards ? ` for ${cards}` : ''}${e.part === 'np' ? ' for the Noble Phantasm' : e.part === 'face' ? ' for normal cards' : ''}`
  const against = e.vs
    ? ` against ${e.vs.traits.map(traitName).join(e.vs.all ? ' and ' : ' or ')}`
    : ''
  const what = {
    atk: `ATK ${signed(value)}${only}`,
    card: `${cards ?? 'All cards'} ${signed(value)}`,
    cardAtk: `Damage of ${cards ?? 'all cards'} ${signed(value)}`,
    power: `Damage ${signed(value)}${only}`,
    np: `NP damage ${signed(value)}`,
    crit: `Critical damage ${signed(value)}${only}`,
    special: `Final damage ${signed(value)}${only}`,
    flat: `Damage ${value < 0 ? '−' : '+'}${Math.abs(value)}${only}`,
    gain: `NP gain ${signed(value)}${only}`,
    def: `Enemy DEF ${signed(-value)}`,
    charge: `NP gauge ${signed(value)}`
  }[e.stat]
  return `${what}${against}`
}
