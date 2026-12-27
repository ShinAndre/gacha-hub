import { expect, it } from 'vitest'
import {
  fill,
  fits,
  kindsOf,
  minute,
  operatorsIn,
  rankEf,
  readGains,
  roleOf,
  rowOf,
  statusOf,
  strikeOf,
  type Operator,
  type Row
} from '../../../src/main/providers/ranking/ef'

const rows = (...list: [string, string][]): Row[] => list.map(([l, d]) => rowOf(l, d)!)
const move = (
  cost: number,
  cooldown: number,
  ...list: [string, string][]
): Operator['skills'][0]['moves'][0] => ({
  cost,
  cooldown,
  rows: rows(...list)
})
const operator = (over: Partial<Operator> = {}): Operator => ({
  id: 'x',
  name: 'X',
  role: 'DPS',
  element: 'Physical',
  atk: 300,
  attributes: { 39: 100, 40: 100, 41: 100, 42: 100 },
  main: 39,
  sub: 40,
  skills: [
    {
      kind: 'basic',
      text: '',
      moves: [move(0, 0, ['BATK SEQ 1 Multiplier', '100%'], ['Finisher ATK Multiplier', '900%'])]
    },
    { kind: 'battle', text: 'Hits.', moves: [move(100, 0, ['DMG Multiplier', '400%'])] },
    {
      kind: 'combo',
      text: 'Hits.',
      moves: [move(0, 18, ['DMG Multiplier', '200%'], ['Ultimate Energy Gain', '10'])]
    },
    { kind: 'ultimate', text: 'Hits.', moves: [move(100, 10, ['DMG Multiplier', '1000%'])] }
  ],
  talents: [],
  ...over
})

it('puts the numbers in the texts', () => {
  const values = new Map([
    ['dmg', 0.3],
    ['time', 5]
  ])
  expect(fill('<@ba.key>DMG</> +{dmg:0%} for {time:0}s, {time+1:0} times, {none:0}', values)).toBe(
    'DMG +30% for 5s, 6 times, ?'
  )
})
it('the class says the role', () => {
  expect([0, 5, 8, 4, 7, 2].map(roleOf)).toEqual([
    'DPS',
    'DPS',
    'DPS',
    'Support',
    'Support',
    'Defender'
  ])
})
it('adds up the hits of a skill', () => {
  expect(
    strikeOf('x', rows(['DMG Multiplier', '350%'], ['Stagger', '10'], ['Slow', '30%']), '')
  ).toBeCloseTo(3.5)
  // two stacks of an infliction, three of what stays longer
  expect(
    strikeOf(
      'x',
      rows(['Base DMG Multiplier', '100%'], ['Bonus DMG Multiplier per Infliction Stack', '50%']),
      ''
    )
  ).toBeCloseTo(2)
  // one or the other
  expect(
    strikeOf(
      'x',
      rows(
        ['DMG Multiplier Against Non-Solidified Enemies', '360%'],
        ['DMG Multiplier Against Solidified Enemies', '630%']
      ),
      ''
    )
  ).toBeCloseTo(6.3)
  expect(
    strikeOf('x', rows(['DMG Multiplier per SEQ', '72%']), 'dealing 5 hits of Heat DMG')
  ).toBeCloseTo(3.6)
  expect(
    strikeOf(
      'x',
      rows(
        ['DMG Over Time Multiplier', '65%'],
        ['DMG Over Time Interval (s)', '0.5'],
        ['Duration (s)', '5']
      ),
      ''
    )
  ).toBeCloseTo(6.5)
  // six slashes before the last one
  expect(
    strikeOf(
      'chr_0005_chen',
      rows(['Slash Multiplier', '81%'], ['Final Strike DMG Multiplier', '1023%']),
      ''
    )
  ).toBeCloseTo(15.09)
})
it('knows what a text puts on the enemy', () => {
  expect(statusOf('Deals Physical DMG and applies Crush.').hits).toBeCloseTo(
    1.5 * 4 * (1 + 89 / 392)
  )
  expect(statusOf('Deals DMG and forcibly applies Corrosion to it.')).toMatchObject({
    all: 0.1,
    lasts: 10
  })
  // when it can be used is not what it does
  expect(statusOf('COMBO TRIGGER: When Crush or Breach consumes stacks.').hits).toBe(0)
  // some are only among the numbers
  expect(statusOf('', rows(['Forced Corrosion Duration (s)', '15']))).toMatchObject({
    all: 0.1,
    lasts: 15
  })
})
it('reads what talents give, and to whom', () => {
  expect(readGains('Gains ATK +8% for 15s. This effect can reach 5 stacks.')).toMatchObject([
    { stat: 'atk', amount: 0.4, team: false, up: 1 }
  ])
  expect(readGains('Enemies sealed by crystals take 20% more Physical DMG.')).toMatchObject([
    { stat: 'taken', amount: 0.2, team: true, kinds: ['Physical'] }
  ])
  // a critical bonus is not a bonus to all damage
  expect(readGains('Gains Critical DMG Dealt +20%.').map((g) => g.stat)).toEqual(['critDmg'])
  expect(readGains('The next basic attack has DMG Dealt +50%.')).toEqual([])
  expect(
    readGains('The team gains Electric DMG Dealt +0.1% for every point of her Intellect.', {
      41: 200
    })[0].amount
  ).toBeCloseTo(0.2)
})
it('what is for few is worth less', () => {
  expect(fits([])).toBe(1)
  expect(fits(['Cryo'])).toBe(0.6)
  expect(kindsOf('Applies temporary Cryo Amp and Nature Amp to the team.', 'Amp')).toEqual([
    'Cryo',
    'Nature'
  ])
})
it('a minute of the simplest operator', () => {
  // 4.5 battle skills, 2.55 combo skills, an ultimate for the energy of 8 skills and its own, and 5 basic chains
  const energy = 8 * 6.5 + 2.55 * 10
  const hits = 4.5 * 4 + 2.55 * 2 + ((energy * 1.2) / 100) * 10 + 5
  const attack = 800 * 1.35 * (1 + 0.005 * 280 + 0.002 * 190)
  const alone = Math.log(hits * attack * (1 + 0.3 * 0.7) * 1.6 * 1.1 * 1.1)
  expect(minute(operator()).damage).toBeCloseTo(alone)
  expect(minute(operator()).help).toBe(0)
  const better = minute(operator({ talents: ['Gains Physical DMG Dealt +16% for 20s.'] }))
  expect(better.damage).toBeCloseTo(alone + Math.log(1.1))
})
it('what a team gains counts for its time, twice', () => {
  const o = operator({ role: 'Support' })
  o.skills[3] = {
    kind: 'ultimate',
    text: 'Grants the team Arts Amp.',
    moves: [move(100, 10, ['Arts Amp', '20%'], ['Duration (s)', '12'])]
  }
  const ultimates = ((8 * 6.5 + 25.5) * 1.2) / 100
  expect(minute(o).help).toBeCloseTo((0.2 * 0.9 * 2 * ultimates * 12) / 60)
})
it('reads the tables of the game, ids and all', () => {
  const words = (id: string): object => ({ id: '@' + id, text: '' })
  const long = '-9223254181335467105'
  const attrs = [
    [2, 300],
    [39, 100],
    [40, 90],
    [41, 80],
    [42, 70]
  ].map(([attrType, attrValue]) => ({ attrType, attrValue }))
  const person = (name: string, profession: number): object => ({
    name: words(name),
    profession,
    charTypeId: 'Pulse',
    mainAttrType: 39,
    subAttrType: 40,
    attributes: [{ Attribute: { attrs } }]
  })
  const growth = {
    skillGroupMap: { a: { skillGroupType: 1, desc: words('5'), skillIdList: ['s'] } },
    talentNodeMap: {
      a: { passiveSkillNodeInfo: { index: 0, level: 1, talentEffectId: 't1' } },
      b: { passiveSkillNodeInfo: { index: 0, level: 2, talentEffectId: 't2' } }
    }
  }
  const patch = (desc: string): object => ({
    blackboard: [{ key: 'atk_scale', value: 4 }],
    coolDown: 0,
    costValue: 100,
    subDescDataList: [{ name: words('6'), desc }]
  })
  const effect = (value: number): object => ({
    desc: words('7'),
    dataList: [
      {
        attachBuff: { blackboard: [{ key: 'up', value }] },
        attachSkill: { blackboard: [], skillId: '' },
        skillBbModifier: { bbKey: '', floatValue: 0, skillId: '' },
        skillParamModifier: { skillId: '' }
      }
    ]
  })
  // the files have the ids as numbers, longer than JavaScript can hold
  const numbers = (o: unknown): string =>
    JSON.stringify(o).replace(/"@(-?\d+)"/g, (_, n: string) => (n.length > 9 ? n : `"${n}"`))
  const texts = [
    numbers({ one: person(long, 0), two: person('4', 4), chr_9000_endmin: person('4', 0) }),
    numbers({ one: growth, two: growth, chr_9000_endmin: growth }),
    numbers({ s: { SkillPatchDataBundle: [patch('100%'), patch('400%')] } }),
    numbers({ t1: effect(0.1), t2: effect(0.2) }),
    JSON.stringify({
      [long]: 'Arclight',
      4: 'Antal',
      5: 'Deals {atk_scale:0%}.',
      6: 'DMG Multiplier',
      7: 'Gains ATK +{up:0%}.'
    })
  ]
  const [one, two] = operatorsIn(texts)
  expect(one).toMatchObject({
    id: 'one',
    name: 'Arclight',
    role: 'DPS',
    element: 'Electric',
    atk: 300,
    talents: ['Gains ATK +20%.']
  })
  expect(one.skills[0]).toMatchObject({
    kind: 'battle',
    text: 'Deals 400%.',
    moves: [{ rows: [{ value: 4 }] }]
  })
  expect(two.role).toBe('Support')
  expect(rankEf(texts).map((x) => [x.name, x.mode])).toEqual([
    ['Arclight', 'DPS'],
    ['Antal', 'Support']
  ])
})
