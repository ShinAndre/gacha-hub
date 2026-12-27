import { expect, it } from 'vitest'
import {
  helpOf,
  movesOf,
  plain,
  rankWw,
  readBuffs,
  roleOf,
  sumOf,
  turn,
  wwTexts,
  type Buff,
  type Person,
  type Skill
} from '../../../src/main/providers/ranking/ww'

const read = (text: string, kit?: string): Buff[] =>
  readBuffs({ name: 'Skill', description: { en: text } }, 'Tess', kit)
const skill = (over: Partial<Skill> = {}): Skill => ({
  name: 'Big One',
  type: 'Resonance Liberation',
  description: { en: 'Deal Aero DMG.' },
  attributes: [{ name: 'Skill DMG', values: ['100%*2'] }],
  hits: [{ damageType: 'Resonance Liberation', kind: 'Damage', scaling: 'ATK', mv: [100] }],
  ...over
})
const person = (over: Partial<Person> = {}): Person => ({
  id: 1,
  slug: 'tess',
  name: 'Tess',
  element: 'aero',
  rarity: 5,
  base: { atk: 400, hp: 10000, def: 1000 },
  ...over
})

it('adds up what a hit is made of', () => {
  expect(sumOf('24.50%*4+97.98%').percent).toBeCloseTo(195.98)
  expect(sumOf('1313+5.97%')).toEqual({ percent: 5.97, flat: 1313 })
})
it('the marks of the game say the role', () => {
  expect(roleOf([2, 7, 26])).toBe('Main DPS')
  expect(roleOf([1, 8, 13])).toBe('Support')
  // it heals, but what it is played for is the next one's damage
  expect(roleOf([1, 4, 17, 22])).toBe('Sub-DPS')
  expect(roleOf([3, 20])).toBe('Sub-DPS')
})
it('an outro makes two kinds of damage stronger', () => {
  expect(
    read(
      'The incoming Resonator has their Fusion DMG Amplified by 20% and Basic Attack DMG Amplified by 25% for 14s.'
    )
  ).toMatchObject([
    { stat: 'amp', amount: 0.2, team: true, fits: 0.8 },
    { stat: 'amp', amount: 0.25, team: true, fits: 0.8 }
  ])
  expect(
    read(
      "Amplify the incoming Resonator's Havoc DMG by 20% and Resonance Skill DMG by 25% for 14s."
    ).map((b) => b.stat)
  ).toEqual(['amp', 'amp'])
})
it('knows its own gains from those of the team', () => {
  expect(read("Tess' Crit. DMG is increased by 40%.")).toMatchObject([
    { stat: 'critDmg', amount: 0.4, team: false }
  ])
  expect(
    read('When Tess is the active Resonator in the team, Aero DMG Bonus is increased by 30%.')
  ).toMatchObject([{ team: false }])
  expect(
    read('When Resonators in the team cast Echo Skill, Tess gains 10% ATK increase.')
  ).toMatchObject([{ stat: 'atk', team: false }])
  expect(
    read(
      'When Tess casts it, the ATK of all nearby Resonators in the team is increased by 20% for 30s.'
    )
  ).toMatchObject([{ stat: 'atk', amount: 0.2, team: true }])
})
it('leaves out what does no damage', () => {
  expect(read('DMG taken by Tess is reduced by 30%.')).toEqual([])
  expect(read('Tess takes 50% less DMG.')).toEqual([])
  expect(read('Increases the DEF of all Resonators in the team by 20%.')).toEqual([])
  expect(read("Deals Aero DMG equal to 150% of Tess' ATK.")).toEqual([])
  expect(read('The Energy Regen is increased by 20% when Basic Attack deals damage.')).toEqual([])
})
it('takes the most that growing effects reach', () => {
  expect(
    read(
      "For every 1% of Tess' Energy Regen exceeding 100%, their DMG is increased by 0.25%, up to 40%."
    )
  ).toMatchObject([{ stat: 'dmg', amount: 0.4, team: true }])
  expect(read('Tess gains 25% ATK, stacking up to 2 times.')[0].amount).toBeCloseTo(0.5)
  // how many stacks there are is told somewhere else
  expect(
    read(
      'Each stack of Enflamement increases Fusion DMG Bonus by 5%.',
      'Tess holds Enflamement, up to 4 stacks.'
    )[0].amount
  ).toBeCloseTo(0.2)
})
it('"increased to" is in place of what there was, and the same thing twice counts once', () => {
  const gains = read(
    'The incoming Resonator gains 15% All DMG Amplification for 16s. After this Resonator under this effect hits, they gain 40% DMG Amplification instead.'
  )
  expect(gains.reduce((s, b) => s + b.amount, 0)).toBeCloseTo(0.4)
  expect(
    read(
      'Tess gains 20% Aero DMG Bonus while dancing.\nWhile dancing Tess gains 20% Aero DMG Bonus.'
    )
  ).toHaveLength(1)
})
it('finds the attacks among the numbers', () => {
  const s = skill({
    attributes: [
      { name: 'Skill DMG', values: ['50%', '100%*2'] },
      { name: 'Healing', values: ['1', '1313+6%'] },
      { name: 'Cooldown', values: ['25', '25'] }
    ],
    hits: [
      { damageType: 'Resonance Liberation', kind: 'Damage', scaling: 'HP', mv: [50, 100] },
      { damageType: 'Resonance Liberation', kind: 'Heal', scaling: 'HP', mv: [1, 6] }
    ]
  })
  expect(movesOf([s, s])).toEqual([
    {
      name: 'Skill',
      skill: 'Big One',
      kind: 'Resonance Liberation',
      damageType: 'Resonance Liberation',
      scaling: 'HP',
      percent: 200,
      cooldown: 25
    }
  ])
})
it('the damage of one attack is its formula', () => {
  // 900 ATK x 1.9 + 350, 70% Crit Rate with 160%, 90% DMG Bonus
  const alone = 2 * (900 * 1.9 + 350) * (1 + 0.7 * 1.6) * 1.9
  expect(turn(person(), [skill()], 'Main DPS').damage).toBeCloseTo(Math.log(alone))
  const more = skill({ description: { en: 'Tess ignores 20% of DEF.' } })
  expect(turn(person(), [more], 'Main DPS').damage).toBeCloseTo(Math.log(alone * 1.1))
  // a bonus of another kind of attack is of no use
  const other = skill({ description: { en: 'Tess gains 50% Heavy Attack DMG Bonus.' } })
  expect(turn(person(), [other], 'Main DPS').damage).toBeCloseTo(Math.log(alone))
})
it('of two ways to play it, counts one', () => {
  const both = skill({
    type: 'Outro Skill',
    attributes: [],
    description: {
      en: 'In Resonance Mode - Echo: all Resonators in the team gain 10% DMG Amplification.\nIn Resonance Mode - Unison: all Resonators in the team gain 30% DMG Amplification.'
    }
  })
  expect(turn(person(), [skill(), both], 'Support').help).toBeCloseTo(0.3)
})
it('25% more for all is a quarter harder', () => {
  expect(
    helpOf(read('Resonators in the team gain 25% All DMG Amplification for 30s.'))
  ).toBeCloseTo(0.25)
  expect(helpOf(read('Tess gains 25% DMG Amplification.'))).toBe(0)
})
it('ranks everyone in the role the game gives', () => {
  const people = [
    person(),
    person({ id: 2, slug: 'una', name: 'Una' }),
    person({ id: 3, slug: 'vi', name: 'Vi' })
  ]
  const text = (s: Skill): string => JSON.stringify({ skills: [s] })
  expect(wwTexts(JSON.stringify(people), 'x/')).toEqual(['x/tess.json', 'x/una.json', 'x/vi.json'])
  const list = rankWw([
    JSON.stringify(people),
    JSON.stringify([
      { Id: 1, Tag: [2] },
      { Id: 2, Tag: [2] },
      { Id: 3, Tag: [1, 13] }
    ]),
    text(skill()),
    text(skill({ attributes: [{ name: 'Skill DMG', values: ['100%*3'] }] })),
    text(skill())
  ])
  expect(list.map((x) => [x.id, x.mode])).toEqual([
    ['tess', 'Main DPS'],
    ['una', 'Main DPS'],
    ['vi', 'Support']
  ])
  expect(list[1].score).toBeGreaterThan(list[0].score)
  expect(plain('Crit. Rate 1,000')).toBe('Crit Rate 1000')
})
