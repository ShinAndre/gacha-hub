import { clean } from '../tier-label'
import type { EffectNames } from './data'

const STATS: Record<string, string> = {
  CHC: 'Crit Chance',
  CHD: 'Crit Damage',
  RES: 'Resilience',
  EFF: 'Effectiveness',
  SPD: 'Speed',
  'PEN%': 'Penetration'
}
/** Some lines of the texts begin with a small letter. */
export const sentence = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)

export const statName = (short: string): string => STATS[short] ?? short

/** Effects the lists of the game have no name for. */
const EFFECTS: Record<string, string> = {
  BT_DMG_ELEMENT_SUPERIORITY: 'Elemental Advantage',
  BT_SEAL_COUNTER: 'Counterattack Block'
}
const SKILLS: Record<string, string> = {
  S1: 'first skill',
  S2: 'second skill',
  S3: 'Ultimate',
  Chain: 'Chain Passive',
  Passive: 'passive'
}

/** The texts of Outerpedia name effects, heroes and equipment with marks: "{D/BT_SEALED}", "{SK/Alice|S2}". */
export function plainWords(text: string, { effects, effectByKey }: EffectNames): string {
  return clean(
    text.replace(/\{([\w-]+)\/([^{}]+)\}/g, (_, kind: string, what: string) => {
      const [name, part] = what.split('|')
      switch (kind) {
        case 'B':
        case 'D': {
          const known = effectByKey[kind === 'B' ? 'buff' : 'debuff'][what]
          return effects[known]?.name ?? EFFECTS[what] ?? capitals(name)
        }
        case 'S':
          return statName(name)
        case 'SK':
          return `${name}'s ${SKILLS[part] ?? part ?? 'skill'}`
        case 'EE':
          return `${name}'s Exclusive Equipment`
        case 'AS':
          return `${name} Set`
        default:
          return name
      }
    })
  )
}

/** "BT_EXTRA_TURN" -> "Extra Turn" */
const capitals = (key: string): string =>
  key
    .replace(/^BT_/, '')
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b[a-z]/g, (c) => c.toUpperCase())
