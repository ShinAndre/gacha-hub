import { expect, it } from 'vitest'
import {
  fgoBench,
  traitWords,
  type FgoEquip,
  type FgoFiles,
  type FgoServant
} from '../../../src/main/providers/bench/fgo'
import {
  calculateFgo,
  effectsOf,
  gaugeTop,
  pointsWorth,
  sourcesOf,
  startFgo,
  traitsFor,
  type FgoBuild
} from '../../../src/shared/fgo-bench'
import { FgoBenchSchema, FgoBuildSchema } from '../../../src/shared/schemas'

type Skill = FgoServant['skills'][number]
type Func = Skill['functions'][number]
type Buff = Func['buffs'][number]
const trait = (name: string, id = 0): { id: number; name: string } => ({ id, name })
const buff = (type: string, over: Partial<Buff> = {}): Buff => ({
  name: type,
  type,
  detail: 'Increase ATK',
  ckSelfIndv: [],
  ckOpIndv: [],
  ...over
})
const func = (
  svals: number | Record<string, number>[],
  buffs: Buff[] = [],
  over: Partial<Func> = {}
): Func => ({
  funcType: 'addStateShort',
  funcTargetType: 'self',
  functvals: [],
  funcquestTvals: [],
  buffs,
  svals: typeof svals === 'number' ? [{ Rate: 1000, Value: svals }] : svals,
  ...over
})
const skill = (id: number, num: number, functions: Func[], over: Partial<Skill> = {}): Skill => ({
  id,
  num,
  name: `Skill ${id}`,
  detail: 'Does something',
  priority: 1,
  functions,
  ...over
})
const card = (adjustAtk: number, adjustTdGauge: number, addAtk = 0, addTdGauge = 0): object => ({
  adjustAtk,
  adjustTdGauge,
  addAtk,
  addTdGauge
})
const equip = (id: number, over: Partial<FgoEquip>): FgoEquip => ({
  id,
  collectionNo: id,
  name: `CE ${id}`,
  flag: 'normal',
  rarity: 5,
  lvMax: 2,
  extraAssets: { faces: { equip: { [id]: 'ce.png' } } },
  atkGrowth: [100, 200],
  hpGrowth: [0, 0],
  skills: [skill(id * 10, 1, [func(100, [buff('upNpdamage')])])],
  ...over
})
const files = {
  nice_equip: [
    equip(1, {
      skills: [
        skill(10, 1, [func(100, [buff('upNpdamage')])], { condLimitCount: 0 }),
        skill(11, 1, [func(150, [buff('upNpdamage')])], { condLimitCount: 4 })
      ]
    }),
    // only for an event, only stars, the bond of another Servant, a gift
    equip(2, { skills: [skill(20, 1, [func([{ Value: 500, EventId: 7 }], [buff('upAtk')])])] }),
    equip(3, { skills: [skill(30, 1, [func(10, [buff('regainStar')])])] }),
    equip(4, { flag: 'svtEquipFriendShip', bondEquipOwner: 9 }),
    equip(5, { flag: 'svtEquipCampaign' }),
    equip(6, { flag: 'svtEquipFriendShip', bondEquipOwner: 100 })
  ],
  nice_trait: { '2002': 'dragon', '3011': 'buffPoison' },
  NiceCard: {
    '1': { '1': card(1000, 3000, 0, 1000), '2': card(1200, 4500), '3': card(1400, 6000) },
    '2': { '1': card(1500, 0, 500), '2': card(1800, 0), '3': card(2100, 0) },
    '3': { '1': card(800, 1000), '2': card(960, 1500), '3': card(1120, 2000) },
    '4': { '1': card(1000, 1000) }
  },
  NiceConstant: {
    ATTACK_RATE: 230,
    ATTACK_RATE_RANDOM_MIN: 900,
    ATTACK_RATE_RANDOM_MAX: 1100,
    CRITICAL_ATTACK_RATE: 2000,
    CRITICAL_TD_POINT_RATE: 2000,
    CHAINBONUS_BUSTER_RATE: 200,
    CHAINBONUS_ARTS_RATE: 200,
    EXTRA_ATTACK_RATE_GRAND: 3500,
    EXTRA_ATTACK_RATE_SINGLE: 2000
  },
  NiceClassRelation: { saber: { saber: 1000, lancer: 2000, archer: 500, berserker: 2000 } },
  NiceClassAttackRate: { saber: 1000 },
  NiceAttributeRelation: { earth: { earth: 1000, human: 1100 } }
} as unknown as FgoFiles

const np = (id: number, functions: Func[], over = {}): FgoServant['noblePhantasms'][number] => ({
  ...skill(id, 1, functions),
  name: 'Blast',
  card: '2',
  npGain: { np: [50], arts: [50], buster: [50], quick: [50], extra: [50] },
  npDistribution: [40, 60],
  ...over
})
const hitAll = (value: number): Func =>
  func([{ Value: value }, { Value: value + 1000 }], [], {
    funcType: 'damageNp',
    funcTargetType: 'enemyAll'
  })
const servant: FgoServant = {
  id: 100,
  collectionNo: 7,
  className: 'saber',
  attribute: 'earth',
  rarity: 5,
  lvMax: 3,
  traits: [trait('classSaber'), trait('genderFemale')],
  cards: ['1', '1', '2', '2', '3'],
  hitsDistribution: { '1': [50, 50], '2': [100], '3': [100], '4': [100] },
  atkGrowth: [100, 500, 1000],
  hpGrowth: [100, 500, 2000],
  skills: [
    skill(1, 1, [func(200, [buff('upAtk')])]),
    skill(2, 2, [func(300, [buff('upCommandall', { ckSelfIndv: [trait('cardBuster')] })])]),
    skill(3, 2, [func(500, [buff('upCommandall', { ckSelfIndv: [trait('cardBuster')] })])], {
      priority: 2
    }),
    skill(4, 3, [
      func(400, [buff('upDamage', { ckOpIndv: [trait('dragon')] })]),
      func([{ Rate: 1000, Value: 3000 }], [], { funcType: 'gainNp' }),
      func(700, [buff('upAtk')], { funcquestTvals: [trait('fieldShore')] }),
      func(900, [buff('upAtk')], { functvals: [trait('genderMale')], funcTargetType: 'ptAll' }),
      func(900, [buff('upAtk')], { funcTargetType: 'ptOther' }),
      func(1, [buff('selfturnendFunction', { detail: 'Increase ATK each turn' })])
    ])
  ],
  classPassive: [skill(5, 1, [func(125, [buff('addDamage')])])],
  appendPassive: [{ num: 100, skill: skill(6, 100, [func(300, [buff('upCriticaldamage')])]) }],
  noblePhantasms: [
    np(80, [hitAll(3000)]),
    np(
      81,
      [
        func(300, [buff('upNpdamage')]),
        hitAll(4000),
        func([{ Value: 200 }], [buff('downDefence')], {
          funcTargetType: 'enemyAll',
          svals2: [{ Value: 400 }]
        })
      ],
      { priority: 2 }
    )
  ]
}
const bench = fgoBench(files, servant)
const build = (over: Partial<FgoBuild> = {}): FgoBuild => ({
  ...startFgo(bench),
  fouAtk: 0,
  fouHp: 0,
  skills: [0, 0, 0],
  critChance: 0,
  enemyClass: 'saber',
  ...over
})

it('gathers what a Servant can be tested with', () => {
  expect(() => FgoBenchSchema.parse(bench)).not.toThrow()
  expect(() => FgoBuildSchema.parse(startFgo(bench))).not.toThrow()
  expect(bench.skills.map((v) => v.map((s) => s.id))).toEqual([['1'], ['2', '3'], ['4']])
  expect(bench.nps.map((n) => [n.id, n.version])).toEqual([
    ['80', 1],
    ['81', 2]
  ])
  expect(bench.ces.map((c) => c.id)).toEqual(['1', '6'])
  // the two of them grow alike
  expect(bench.growths).toHaveLength(2)
  expect(() => fgoBench(files, {} as FgoServant)).toThrow('no data')
})
it('reads whom an effect is for, and what it needs', () => {
  const [skill3] = bench.skills[2]
  expect(skill3.effects.map((e) => [e.stat, e.values[0][0], e.vs?.traits, e.when])).toEqual([
    ['power', 0.4, ['dragon'], undefined],
    ['charge', 0.3, undefined, undefined],
    ['atk', 0.7, undefined, 'on a field with Shore']
  ])
  expect(skill3.left).toEqual(['selfturnendFunction: Increase ATK each turn'])
  expect(traitWords('alignmentGood')).toBe('Good')
  expect(traitWords('buffBurn')).toBe('Burn state')
})
it('counts the damage as the documents of Atlas Academy say', () => {
  const r = calculateFgo(bench, build())
  expect(r.hits.map((h) => h.play)).toEqual(['np', 'buster', 'buster', 'extra'])
  const [n, second, third, extra] = r.hits
  // NP: 400% × Buster 1.5 × NP damage 30%, plus 125
  expect(n.average).toBeCloseTo(1000 * 4 * 1.5 * 0.23 * 1.3 + 125, 4)
  expect(n.low).toBeCloseTo(1000 * 4 * 1.5 * 0.23 * 1.3 * 0.9 + 125, 4)
  // DEF −20% holds after it; first Buster 0.5, Buster chain 20% of ATK
  expect(second.average).toBeCloseTo(1000 * (0.5 + 1.8) * 0.23 * 1.2 + 125 + 200, 4)
  expect(third.average).toBeCloseTo(1000 * (0.5 + 2.1) * 0.23 * 1.2 + 125 + 200, 4)
  expect(second.critical).toBeCloseTo(1000 * (0.5 + 1.8) * 0.23 * 1.2 * 2 + 325, 4)
  expect(extra.average).toBeCloseTo(1000 * (0.5 + 1) * 0.23 * 1.2 * 3.5 + 125, 4)
  expect(r.all).toBeCloseTo(r.total + n.average * 2, 4)
})
it('counts class, attribute, levels, Overcharge, skills and the traits ticked', () => {
  const np1 = (over: Partial<FgoBuild>): number =>
    calculateFgo(bench, build(over)).hits[0].average - 125
  const base = np1({})
  expect(np1({ enemyClass: 'lancer' }) / base).toBeCloseTo(2)
  expect(np1({ enemyAttribute: 'human' }) / base).toBeCloseTo(1.1)
  expect(np1({ npLevel: 2 }) / base).toBeCloseTo(5 / 4)
  expect(np1({ level: 2 }) / base).toBeCloseTo(0.5)
  expect(np1({ skills: [1, 0, 0] }) / base).toBeCloseTo(1.2)
  expect(np1({ skills: [0, 1, 0] }) / base).toBeCloseTo(1.5)
  expect(np1({ skills: [0, 1, 0], versions: [0, 0, 0] }) / base).toBeCloseTo(1.3)
  expect(np1({ ce: '1', ceLevel: 2, ceMax: true }) / base).toBeCloseTo((1200 * 1.45) / 1300)
  const dragon = build({ skills: [0, 0, 1] })
  expect(traitsFor(bench, dragon)).toEqual(['dragon'])
  expect(np1(dragon)).toBeCloseTo(base)
  expect(np1({ ...dragon, enemyTraits: ['dragon'] }) / base).toBeCloseTo(1.7 / 1.3)
  // the field is not there until it is said
  const field = effectsOf(bench, dragon).find((g) => g.effect.when)!
  expect(field.on).toBe(false)
  expect(np1({ ...dragon, on: { [field.effect.id]: true } }) / base).toBeCloseTo(1.7)
  // more DEF taken away, for the cards after
  const cards = (overcharge: number): number =>
    calculateFgo(bench, build({ overcharge })).hits[1].average
  expect((cards(2) - 325) / (cards(1) - 325)).toBeCloseTo(1.4 / 1.2)
})
it('counts the NP gauge hit by hit', () => {
  const arts = calculateFgo(bench, build({ turn: ['arts', 'arts', 'arts'], skills: [0, 0, 1] }))
  // 0.5% × (first Arts 1 + 3 / 4.5 / 6) × 2 hits, Extra 0.5% × (1 + 1), chain 20%
  expect(arts.hits.map((h) => Number(h.gain.toFixed(4)))).toEqual([0.04, 0.055, 0.07, 0.01])
  expect(arts.gaugeBefore).toBeCloseTo(0.3)
  expect(arts.gaugeAfter).toBeCloseTo(0.3 + 0.2 + 0.175)
  // using the Noble Phantasm empties it
  expect(calculateFgo(bench, build({ skills: [0, 0, 1] })).gaugeAfter).toBeCloseTo(0.005)
  expect([1, 2, 5].map(gaugeTop)).toEqual([1, 2, 3])
})
it('has no Extra Attack nor chain with the card of another Servant, and all first bonuses with three colours', () => {
  const other = calculateFgo(bench, build({ turn: ['buster', 'buster', 'other'] }))
  expect(other.hits).toHaveLength(2)
  expect(other.hits[1].average).toBeCloseTo(1000 * 2.3 * 0.23 + 125, 4)
  expect(
    sourcesOf(bench, build({ turn: ['buster', 'buster', 'other'] })).map((s) => s.kind)
  ).toEqual(['passive'])
  const mixed = calculateFgo(bench, build({ turn: ['quick', 'arts', 'buster'] }))
  expect(mixed.hits[1].average).toBeCloseTo(1000 * (0.5 + 1.2) * 0.23 + 125, 4)
  expect(mixed.hits[3].average).toBeCloseTo(1000 * 1.5 * 0.23 * 2 + 125, 4)
})
it('says which bonus is worth more', () => {
  const worth = pointsWorth(bench, build())
  expect(worth[0].gain).toBeGreaterThan(worth.at(-1)!.gain)
  expect(worth.find((w) => w.team === 'arts')?.gain).toBe(0)
})
it.each([
  ['damageNpIndividual', { Target: 2002, Correction: 1500 }, { enemyTraits: ['dragon'] }, 1.5],
  [
    'damageNpStateIndividualFix',
    { Target: 3011, Correction: 2000 },
    { enemyTraits: ['buffPoison'] },
    2
  ],
  ['damageNpRare', { Correction: 1500 }, { enemyTraits: ['lowRarity'] }, 1.5],
  ['damageNpHpratioLow', { Target: 6000 }, { hpLeft: 0.5 }, 1.75],
  [
    'damageNpIndividualSum',
    { Value2: 1000, Correction: 100, ParamAddMaxCount: 10, TargetList: [3011] },
    { count: 50 },
    2
  ],
  [
    'damageNpIndividualSum',
    { Value2: 1500, Correction: 0, ParamAddMaxCount: 0, TargetList: [2002, 3011] },
    { enemyTraits: ['buffPoison'] },
    1.5
  ],
  [
    'damageNpAndOrCheckIndividuality',
    { Correction: 2000, AndCheckIndividualityList: [2002, 3011] },
    { enemyTraits: ['buffPoison', 'dragon'] },
    2
  ],
  ['damageNpBattlePointPhase', { Value2: 1000, Correction: 100 }, { count: 5 }, 1.5]
])('knows the Noble Phantasms of type %s', (funcType, v, over, times) => {
  const f = func([{ Value: 4000, ...v } as unknown as Record<string, number>], [], {
    funcType,
    funcTargetType: 'enemy'
  })
  const b = fgoBench(files, { ...servant, noblePhantasms: [np(90, [f])] })
  const at = (o: Partial<FgoBuild>): number =>
    calculateFgo(b, { ...build(), np: '90', ...o }).hits[0].average - 125
  expect(at(over) / at({})).toBeCloseTo(times)
})
it('says when a Noble Phantasm works in a way it does not know', () => {
  const f = func(4000, [], { funcType: 'damageNpNew', funcTargetType: 'enemy' })
  expect(fgoBench(files, { ...servant, noblePhantasms: [np(90, [f])] }).nps[0].left).toHaveLength(1)
})
