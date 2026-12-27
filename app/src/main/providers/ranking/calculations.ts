import { opAddress } from '../op/data'
import { BENCH_FILES, benchFile } from '../bench/hsr'
import { FGO_BENCH_FILES, fgoBenchFile } from '../bench/fgo'
import { ATLAS, ATLAS_PAGE } from '../fgo/data'
import type { Calculation } from './calculated'
import { wwTexts } from './ww'
import { zzzTexts } from './zzz'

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

const ARKNIGHTS =
  'https://raw.githubusercontent.com/ArknightsAssets/ArknightsGamedata/master/en/gamedata/excel/'
export const akCalculation: Calculation = {
  game: 'ak',
  version: 1,
  sourceUrl: 'https://github.com/ArknightsAssets/ArknightsGamedata',
  files: ['character_table', 'skill_table', 'uniequip_table', 'battle_equip_table'].map(
    (n) => `${ARKNIGHTS}${n}.json`
  ),
  modes: ['Vanguard', 'Guard', 'Defender', 'Sniper', 'Caster', 'Medic', 'Supporter', 'Specialist'],
  min: 350,
  about: [
    TRIAL,
    'Every operator is at the top level of its rarity with full Trust, no Potentials, skills at their highest mastery and its best module, with the skill that suits it best.',
    'Each class is ranked for what it is there for: damage to one and three enemies of low, middle and high DEF and RES, in a wave of 20 seconds and over a whole stage; what it can take; healing; Deployment Points; and what it does for the others or against the enemies.',
    'Range, how easy it is to place and special tricks of a stage are not counted.',
    SHARES
  ]
}

export const opCalculation: Calculation = {
  game: 'op',
  version: 1,
  sourceUrl: 'https://github.com/Sevih/outerpedia',
  files: [
    'generated/damage/characters',
    'generated/damage/buffs',
    'generated/damage/equipment',
    'generated/characters-slug-to-id',
    'generated/characters'
  ].map(opAddress),
  modes: ['DPS', 'Support', 'Defender', 'Healer'],
  min: 99,
  about: [
    TRIAL,
    'Every hero is at the top level with all its stars, skills and its exclusive equipment. The rest of the equipment is worth the same for all, with ATK, DEF or HP as its first stat, whichever suits the hero best.',
    'Each plays its turns by the damage formula of the game against one boss and against four enemies, next to the same three heroes. Counted are its own damage and what the others deal more thanks to it, what it can take, and healing, shields and what the enemies do less.',
    'Heroes are compared with those of the same task: strikers, wizards and vanguards deal damage; tacticians and enchanters help; defenders and healers have a list of their own.',
    'Bosses that ask for something special and duels between players are not counted.',
    SHARES
  ]
}
export const lcCalculation: Calculation = {
  game: 'lc',
  version: 1,
  sourceUrl: 'https://github.com/pixelenjoyer57-droid/limbus-calculator',
  files: [
    'https://raw.githubusercontent.com/pixelenjoyer57-droid/limbus-calculator/HEAD/public/gamedata/identities.json'
  ],
  modes: ['Overall'],
  min: 150,
  about: [
    TRIAL,
    'Every identity is at the same level and at Uptie 4, without E.G.O. It fights eight turns against one enemy with the rolls, coins, sanity, critical hits and statuses of the game, in a team that brings the statuses it asks for.',
    'Counted are damage (with that of the statuses it leaves on the enemy), how well it clashes, what it can take and what it does for the others.',
    'Teams built around one faction, and effects the data only tells in words, are counted in part.',
    "Data by the contributors of the Limbus Company Wiki, put into rules by Sinner's Workshop (CC BY-SA 4.0).",
    SHARES
  ]
}
const ZZZ_FILES = 'https://raw.githubusercontent.com/frzyc/genshin-optimizer/HEAD/libs/zzz/'
export const zzzCalculation: Calculation = {
  game: 'zzz',
  version: 1,
  sourceUrl: 'https://github.com/frzyc/genshin-optimizer',
  files: [`${ZZZ_FILES}stats/src/allStat_gen.json`],
  more: (first) => zzzTexts(first, `${ZZZ_FILES}dm-localization/assets/locales/en/`),
  modes: ['DPS', 'Stun', 'Support'],
  min: 45,
  about: [
    TRIAL,
    'Every agent is at level 60 with skills at 12, all core and potential levels, no Mindscape Cinema, and W-Engine and Drive Discs of the same worth. Counted is a minute of a fight in a team it goes well with.',
    'DPS is damage with its critical hits, anomalies and the DEF it gets past; Stun adds Daze and what makes the team hit harder; Support is mostly what the others gain.',
    'The files have no times: how long a skill takes is worked out from the Decibels it gives. Mechanics only told in words are read from the text, and the unusual ones count in part.',
    'Numbers and texts from the Zenless Optimizer by frzyc and others (MIT).',
    SHARES
  ]
}
const WW_FILES = 'https://raw.githubusercontent.com/ahmdilhaam/wuwa-tools/HEAD/src/lib/data/game/'
export const wwCalculation: Calculation = {
  game: 'ww',
  version: 1,
  sourceUrl: 'https://github.com/ahmdilhaam/wuwa-tools',
  files: [
    `${WW_FILES}characters.json`,
    'https://raw.githubusercontent.com/Arikatsu/WutheringWaves_Data/HEAD/BinData/role/roleinfo.json'
  ],
  more: (first) => wwTexts(first, `${WW_FILES}skills/`),
  modes: ['Main DPS', 'Sub-DPS', 'Support'],
  min: 45,
  about: [
    TRIAL,
    'Every Resonator is at level 90 with skills at 10, no Resonance Chain (4-stars too), and weapon and Echoes of the same worth. Counted is one turn of a team of three, some 25 seconds, in a team that fits.',
    'Main DPS is the damage in its time on the field; Sub-DPS is what it deals in a short time and how much harder it makes the next one hit; Support is mostly what the whole team gains, and then healing.',
    'The files have no times: a stronger hit is taken to need longer. What a skill gives is read from its text, and what only some teams can use counts in part.',
    'Numbers and texts from wuwa-tools by ahmdilhaam (MIT) and the marks of the roles from WutheringWaves_Data.',
    SHARES
  ]
}
const EF_TABLES = 'https://raw.githubusercontent.com/rmxlinux/EndfieldData/HEAD/TableCfg/'
export const efCalculation: Calculation = {
  game: 'ef',
  version: 1,
  sourceUrl: 'https://github.com/rmxlinux/EndfieldData',
  files: [
    'CharacterTable',
    'CharGrowthTable',
    'SkillPatchTable',
    'PotentialTalentEffectTable',
    'I18nTextTable_EN'
  ].map((t) => `${EF_TABLES}${t}.json`),
  modes: ['DPS', 'Support', 'Defender'],
  min: 27,
  about: [
    TRIAL,
    'Every operator is at level 90 with skills and talents at the highest level, no potentials, and weapon and gear of the same worth. Counted is a minute of a fight in a team of four that brings what the skills ask for.',
    'DPS (guards, casters, strikers) is mostly the damage in that minute; Support (supporters, vanguards) is mostly what the team gains, also in Skill Points; Defender adds what is healed and kept off the team.',
    'Skill Points, Ultimate Energy and cooldowns say how often each skill comes. Some hits are only told in words and are counted by hand; enemies in groups are not counted.',
    'Numbers and texts from the tables of the game collected in EndfieldData.',
    SHARES
  ]
}
const CZN_PAGES =
  'https://raw.githubusercontent.com/workingyuanyuan/czn-wiki/HEAD/src/content/docs/combatants/'
export const cznCalculation: Calculation = {
  game: 'czn',
  version: 1,
  sourceUrl: 'https://yuanaruru.com/czn-wiki/',
  files: [`${CZN_PAGES}index.md`],
  more: (first) => [
    ...new Set(
      [...first.matchAll(/\]\(\/combatants\/([\w-]+)\/\)/g)].map((m) => `${CZN_PAGES}${m[1]}.md`)
    )
  ],
  modes: ['Damage', 'Vanguard', 'Controller'],
  min: 36,
  about: [
    TRIAL,
    'Every combatant plays the best turn their own cards allow, each card once and with the best of its Epiphanies, in a fight of four turns. Attack, Defense and the Ego Skill count; equipment, partners and potentials do not.',
    'Damage (strikers, hunters, rangers, psionics) is mostly damage; Vanguard adds shields and healing; Controller is mostly what the team gains: Action Points, cards, more damage.',
    'Effects that cards only name, such as Mark, Fracture or Morale, have a value set by hand from their explanation in the game, and how often a condition comes true is assumed. Two combatants close to each other can be in the wrong order.',
    'Texts of the cards from the czn-wiki project. The newest combatants appear when their page is written.',
    SHARES
  ]
}
export const CALCULATIONS = [
  hsrCalculation,
  fgoCalculation,
  akCalculation,
  opCalculation,
  lcCalculation,
  zzzCalculation,
  wwCalculation,
  efCalculation,
  cznCalculation
]
