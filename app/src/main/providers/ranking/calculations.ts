import { BENCH_FILES, benchFile } from '../bench/hsr'
import { FGO_BENCH_FILES, fgoBenchFile } from '../bench/fgo'
import { ATLAS, ATLAS_PAGE } from '../fgo/data'
import type { Calculation } from './calculated'

const TRIAL =
  'Made by this app from the numbers in the game files, with no tier list of other sites. It is on trial: where it disagrees with the published lists, trust those first.'
const SHARES =
  'Each role is ranked on its own, and the tiers are shares of it: SS is the best tenth.'

export const hsrCalculation: Calculation = {
  game: 'hsr',
  version: 4,
  sourceUrl: 'https://github.com/Mar-7th/StarRailRes',
  files: BENCH_FILES.map(benchFile),
  modes: ['DPS', 'Support', 'Healing and shields'],
  min: 60,
  about: [
    TRIAL,
    'DPS: damage to one, three and five enemies with the best equipment the app finds, at Eidolon 0, plus what the character adds to the team. Support: how much strong damage dealers gain. Healing and shields: HP restored and damage blocked.',
    `A small part of the score goes down with age. ${SHARES}`,
    'Elation DMG uses the formula worked out by the community, because the files do not have it.',
    'Not calculated: supports and healers whose skills have not been read by hand yet. Fu Xuan takes damage in place of her team, which cannot be compared with healing.'
  ]
}

/** Everything but the Craft Essences: all the Servants are measured with the same ones. */
export const FGO_TIER_FILES = FGO_BENCH_FILES.filter((f) => f !== 'nice_equip')
export const fgoCalculation: Calculation = {
  game: 'fgo',
  version: 1,
  sourceUrl: ATLAS_PAGE,
  files: [`${ATLAS}/export/NA/nice_servant.json`, ...FGO_TIER_FILES.map(fgoBenchFile)],
  modes: ['Damage to all enemies', 'Damage to one enemy', 'Support'],
  min: 320,
  about: [
    TRIAL,
    'Every Servant is at the top level of its rarity without Grails, with skills at level 10. The Noble Phantasm is at level 1 for 4★ and 5★ Servants and at level 5 for the others.',
    'Damage to all enemies: the Noble Phantasms used in three turns with two supports, and how many the NP gauge allows. Damage to one enemy: three turns against a boss. Support: how much the skills and the Noble Phantasm raise the damage, the NP gauge and the safety of the others.',
    'Damage against a trait counts in part, more when the trait is common among Servants.',
    SHARES
  ]
}

export const CALCULATIONS = [hsrCalculation, fgoCalculation]
