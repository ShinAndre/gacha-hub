import { expect, it } from 'vitest'
import { hsrBench, type BenchFiles } from '../../../src/main/providers/bench/hsr'
import { SAID } from '../../../src/main/providers/bench/said'
import { bonusesOf, hitsOf } from '../../../src/main/providers/bench/text'
import {
  calculate,
  leftOf,
  rollsWorth,
  sentence,
  superBreakOf,
  type Bench,
  type BenchBonus,
  type BenchBuild
} from '../../../src/shared/bench'
import { accountBuild, startBuild } from '../../../src/shared/bench-start'
import { BenchBuildSchema, BenchSchema } from '../../../src/shared/schemas'
import type { Build, ShowcaseCharacter } from '../../../src/shared/types'

const text = (desc: string, ...params: number[][]): { desc: string; params: number[][] } => ({
  desc,
  params: params.length ? params : [[]]
})
const brief = (desc: string, ...params: number[][]): unknown[] =>
  bonusesOf(text(desc, ...params), 'x').bonuses.map((b) => [
    b.stat,
    Number(b.values.at(-1)!.toFixed(4)),
    ...(b.only ? [b.only.join()] : []),
    ...(b.most > 1 ? [`x${b.most}`] : []),
    ...(b.start === 0 ? ['off'] : []),
    ...(b.need ? [`${b.need.stat}>=${b.need.min}`] : [])
  ])

it('reads whom a move hits, how many times and with which stat', () => {
  const hits = (desc: string, ...p: number[]): unknown[] =>
    hitsOf(text(desc, p)).map((h) => [h.values[0], h.of, h.to, h.times?.[0], h.kind])
  expect(
    hits(
      "Deals Ice DMG equal to #1[i]% of Ann's ATK to one designated enemy and Ice DMG equal to #2[i]% of Ann's ATK to adjacent targets.",
      1.5,
      0.5
    )
  ).toEqual([
    [1.5, 'atk', 'one', undefined, undefined],
    [0.5, 'atk', 'near', undefined, undefined]
  ])
  expect(
    hits(
      "Deals #2[i] instance(s) of DMG, with each instance being Wind DMG equal to #1[i]% of Ann's Max HP dealt to one random enemy.",
      0.4,
      5
    )
  ).toEqual([[0.4, 'hp', 'random', 5, undefined]])
  expect(hits("Restores HP equal to 10% of Ann's Max HP.")).toEqual([])
})
it('reads bonuses, how many times they add up, for whom and from which stat on', () => {
  expect(brief("Increases the wearer's CRIT Rate by 6%.")).toEqual([['cr', 0.06]])
  expect(brief('DMG dealt by Skill and Ultimate increases by 20%.')).toEqual([
    ['dmg', 0.2, 'skill,ult']
  ])
  expect(
    brief(
      "After an attack, the wearer's ATK increases by 5%. This effect can stack up to 6 time(s)."
    )
  ).toEqual([['atkP', 0.05, 'x6']])
  expect(
    brief(
      "When the wearer's SPD is greater than or equal to 120/160, CRIT Rate increases by 10%/18%."
    )
  ).toEqual([
    ['cr', 0.1, 'spd>=120'],
    ['cr', 0.08, 'spd>=160']
  ])
  expect(brief("Reduces all enemies' DEF by 30%.")).toEqual([['shred', 0.3]])
  expect(brief('Enemies receive 12% increased DMG.')).toEqual([['vuln', 0.12]])
  expect(brief("Increases a single ally's DMG by 33% for 1 turn(s).")).toEqual([
    ['dmg', 0.33, 'off']
  ])
  expect(brief("During the Ultimate, reduces all enemies' All-Type RES by 20%.")).toEqual([
    ['pen', 0.2, 'ult']
  ])
})
it('never turns into a bonus what it does not understand', () => {
  const { bonuses, left } = bonusesOf(text('Something odd happens by 5% ATK.'), 'x')
  expect(bonuses).toEqual([])
  expect(left).toHaveLength(1)
})
it('reads Elation DMG and what raises it, but not the points', () => {
  const hits = hitsOf(
    text(
      'Deals 50% Fire Elation DMG to all enemies and deals 20 additional instance(s) of DMG. Each instance deals 25% Fire Elation DMG to one random enemy.'
    )
  )
  expect(hits.map((h) => [h.values[0], h.of, h.kind, h.to, h.times?.[0]])).toEqual([
    [0.5, 'elation', 'elation', 'all', undefined],
    [0.25, 'elation', 'elation', 'random', 20]
  ])
  expect(brief('The Elation DMG dealt by the wearer ignores 10% of the target’s DEF.')).toEqual([
    ['shred', 0.1, 'elation']
  ])
  expect(brief("Increases the wearer's Elation by 40%.")).toEqual([['elation', 0.4]])
  expect(brief('Elation DMG dealt by Ann merrymakes by 15%.')).toEqual([['merry', 0.15]])
})
it('keeps the numbers of every level beside the sentence', () => {
  const [b] = bonusesOf(text('Increases ATK by #1[i]%.', [0.1], [0.2]), 'x').bonuses
  expect([1, 2, 9].map((l) => sentence(b, l))).toEqual([
    'Increases ATK by 10%.',
    'Increases ATK by 20%.',
    'Increases ATK by 20%.'
  ])
})

const flat = (base: number, step = 0): { base: number; step: number } => ({ base, step })
const promotion = { hp: flat(1000), atk: flat(600), def: flat(400) }
const skill = (
  id: string,
  type: string,
  desc: string,
  params: number[][]
): BenchFiles['character_skills'][string] => ({
  id,
  name: `Move ${id}`,
  type,
  type_text: type,
  icon: 'i.png',
  desc,
  params
})
const affix = (...names: string[]): BenchFiles['relic_main_affixes'][string] => ({
  affixes: Object.fromEntries(
    names.map((property, i) => [String(i), { property, base: 0.05, step: 0.01 }])
  )
})
const files: BenchFiles = {
  characters: {
    '1': {
      id: '1',
      path: 'Warrior',
      element: 'Ice',
      max_sp: 120,
      ranks: ['11', '12'],
      skills: ['101', '102', '103', '1102'],
      skill_trees: ['201', '202', '203']
    }
  },
  character_promotions: {
    '1': {
      values: [{ ...promotion, spd: flat(100), crit_rate: flat(0.05), crit_dmg: flat(0.5) }]
    }
  },
  character_skills: {
    '101': skill('101', 'Normal', "Deals Ice DMG equal to #1[i]% of Ann's ATK to one enemy.", [
      [1],
      [2]
    ]),
    '102': skill('102', 'BPSkill', "Deals Ice DMG equal to 300% of Ann's ATK to one enemy.", [[]]),
    '103': skill('103', 'Talent', 'Talks a lot.', [[]]),
    // a later version of the kit takes the place of the first
    '1102': skill('1102', 'BPSkill', "Deals Ice DMG equal to 400% of Ann's ATK to all enemies.", [
      []
    ])
  },
  character_skill_trees: {
    '201': {
      id: '201',
      name: '',
      icon: '',
      desc: '',
      params: [],
      levels: [{ properties: [] }],
      level_up_skills: [{ id: '101' }]
    },
    '202': {
      id: '202',
      name: 'ATK Boost',
      icon: '',
      desc: '',
      params: [],
      levels: [{ properties: [{ type: 'AttackAddedRatio', value: 0.1 }] }],
      level_up_skills: []
    },
    '203': {
      id: '203',
      name: 'Cold',
      icon: '',
      desc: 'Fire DMG increases by 50%. Ice DMG increases by 25%.',
      params: [[]],
      levels: [{ properties: [] }],
      level_up_skills: []
    }
  },
  character_ranks: {
    '11': {
      id: '11',
      name: 'One',
      desc: 'Increases CRIT DMG by 50%.',
      icon: '',
      level_up_skills: []
    },
    '12': {
      id: '12',
      name: 'Two',
      desc: 'Basic ATK Lv. +1, up to a maximum of Lv. 10.',
      icon: '',
      level_up_skills: [{ id: '101', num: 1 }]
    }
  },
  light_cones: {
    '5': { id: '5', name: 'Cone', rarity: 5, path: 'Warrior', icon: '' },
    '6': { id: '6', name: 'Of others', rarity: 5, path: 'Mage', icon: '' }
  },
  light_cone_promotions: { '5': { values: [{ ...promotion, atk: flat(400) }] } },
  light_cone_ranks: {
    '5': {
      desc: "Increases the wearer's ATK by #1[i]%.",
      params: [[0.2], [0.3]],
      properties: [
        [{ type: 'AttackAddedRatio', value: 0.2 }],
        [{ type: 'AttackAddedRatio', value: 0.3 }]
      ]
    }
  },
  relic_sets: {
    '7': {
      id: '7',
      name: 'Pair',
      desc: ['Ice DMG +10%.', 'Hm.'],
      properties: [[{ type: 'IceAddedRatio', value: 0.1 }], []],
      icon: ''
    },
    '8': { id: '8', name: 'Orbit', desc: ['Nice view.'], properties: [[]], icon: '' }
  },
  relic_main_affixes: {
    '51': affix('HPDelta'),
    '52': affix('AttackDelta'),
    '53': affix('AttackAddedRatio', 'CriticalDamageBase'),
    '54': affix('AttackAddedRatio', 'SpeedDelta'),
    '55': affix('IceAddedRatio', 'FireAddedRatio'),
    '56': affix('AttackAddedRatio', 'SPRatioBase')
  },
  relic_sub_affixes: {
    '5': {
      affixes: {
        '1': { property: 'CriticalChanceBase', base: 0.02, step: 0.004, step_num: 2 },
        '2': { property: 'HPAddedRatio', base: 0.03, step: 0.004, step_num: 2 }
      }
    }
  }
}
const bench = hsrBench(files, '1')
const bare = (): BenchBuild => ({
  ...startBuild(bench),
  mains: { head: '', hands: '', body: '', feet: '', sphere: '', rope: '' },
  subs: {},
  uses: {}
})

it('gathers what a character can be tested with', () => {
  expect(() => BenchSchema.parse(bench)).not.toThrow()
  expect(bench.moves.map((m) => m.id)).toEqual(['101', '1102'])
  expect(bench.cones.map((c) => c.name)).toEqual(['Cone'])
  // the text only says again what is among the stats, and fire is not for an Ice character
  expect(bench.cones[0].bonuses).toEqual([])
  expect(bench.traces.flatMap((t) => t.bonuses.map((x) => x.values[0]))).toEqual([0.25])
  expect(() => hsrBench(files, '2')).toThrow('no data')
})
it('counts stats and damage with the formula of the game', () => {
  const b = { ...bare(), uses: { '101': 3 }, levels: { ...bare().levels, basic: 2 } }
  const r = calculate(bench, b)
  // (600 + 400) × (1 + 10% trace + 20% cone)
  expect(r.menu.atk).toBeCloseTo(1300)
  const basic = r.moves.find((m) => m.move.id === '101')!
  // 200% × 1300 × Ice 10% + 25% × DEF of level 90 × not broken
  const flatHit = 2 * 1300 * 1.35 * (100 / 210) * 0.9
  expect(basic.critical).toBeCloseTo(flatHit * 1.5, 4)
  expect(basic.main).toBeCloseTo(flatHit * 1.025, 4)
  expect(r.perCycle).toBeCloseTo(flatHit * 1.025, 4)
  const strong = calculate(bench, {
    ...b,
    weak: false,
    broken: true,
    team: { shred: 0.5, vuln: 0.2 }
  })
  expect(strong.moves[0].critical).toBeCloseTo(2 * 1300 * 1.35 * 1.5 * (100 / 155) * 0.8 * 1.2, 4)
})
it('counts Elation DMG from Elation and the points, never from ATK or DMG Boost', () => {
  const laughs: BenchFiles = {
    ...files,
    characters: {
      '1': {
        ...files.characters['1'],
        path: 'Elation',
        skills: ['101', '104', '105']
      }
    },
    character_skills: {
      ...files.character_skills,
      '104': skill('104', 'ElationDamage', 'Deals 50% Ice Elation DMG to all enemies.', [[]]),
      '105': skill('105', 'Ultra', 'Deals 40% Ice Elation DMG to all enemies.', [[]])
    }
  }
  const joy = hsrBench(laughs, '1')
  expect(() => BenchSchema.parse(joy)).not.toThrow()
  expect(joy.elation).toEqual({ punchline: 30, banger: 60 })
  const b: BenchBuild = { ...bare(), cone: '', team: { elation: 0.5, merry: 0.25 } }
  const of = (x: BenchBuild, id: string): number =>
    calculate(joy, x).moves.find((m) => m.move.id === id)!.critical
  // CRIT DMG 50%, DEF of level 90, not broken; 30 points of Punchline, 60 of Certified Banger
  const rest = 7535.107 * 1.5 * 1.25 * 1.5 * (100 / 210) * 0.9
  expect(of(b, '104')).toBeCloseTo(0.5 * rest * (1 + 150 / 270), 3)
  expect(of(b, '105')).toBeCloseTo(0.4 * rest * (1 + 300 / 300), 3)
  expect(of({ ...b, punchline: 0, banger: 240 }, '104')).toBeCloseTo(0.5 * rest, 3)
  expect(of({ ...b, punchline: 0, banger: 240 }, '105')).toBeCloseTo(0.4 * rest * 3.5, 3)
  const strong = { ...b, team: { ...b.team, atkP: 1, dmg: 1 } }
  expect(of(strong, '104')).toBeCloseTo(of(b, '104'), 3)
  expect(of(strong, '101')).toBeGreaterThan(of(b, '101'))
  // the formula is known for level 80 alone
  expect(of({ ...b, level: 70 }, '104')).toBe(0)
})
const extra = (x: Partial<BenchBonus> & Pick<BenchBonus, 'stat' | 'values'>): BenchBonus => ({
  id: 'x',
  text: '',
  numbers: [],
  most: 1,
  start: 1,
  ...x
})
const withExtra = (from: Bench, ...bonuses: BenchBonus[]): Bench => ({
  ...from,
  traces: [...from.traces, { ...from.traces[0], id: 'more', bonuses, left: [], adds: [] }]
})
it('adds to the multiplier of a single move, and to one hit of it', () => {
  const b = { ...bare(), enemies: 3 }
  const of = (x: Bench, id: string, enemies = 3): number =>
    calculate(x, { ...b, enemies }).moves.find((m) => m.move.id === id)!.main
  const plain = of(bench, '1102')
  // 400% becomes 500%, and the Basic ATK stays the same
  const more = withExtra(bench, extra({ stat: 'multi', values: [1], moves: ['1102'] }))
  expect(() => BenchSchema.parse(more)).not.toThrow()
  expect(of(more, '1102')).toBeCloseTo(plain * 1.25, 4)
  expect(of(more, '101')).toBeCloseTo(of(bench, '101'), 4)
  const second = extra({ stat: 'multi', values: [1], moves: ['1102'], hits: [1] })
  expect(of(withExtra(bench, second), '1102')).toBeCloseTo(plain, 4)
  // so many times against one enemy, two, or more
  const crowd = extra({ stat: 'multi', values: [1], moves: ['1102'], crowd: [4, 2] })
  expect(of(withExtra(bench, crowd), '1102', 1)).toBeCloseTo(plain * 2, 4)
  expect(of(withExtra(bench, crowd), '1102', 2)).toBeCloseTo(plain * 1.5, 4)
  expect(of(withExtra(bench, crowd), '1102', 5)).toBeCloseTo(plain * 1.5, 4)
})
it('turns the CRIT Rate beyond 100% into CRIT DMG', () => {
  const fight = (value: number): { cr: number; cd: number } =>
    calculate(withExtra(bench, extra({ stat: 'cr', values: [value], over: 2 })), bare()).fight
  expect(fight(0.5)).toMatchObject({ cr: 0.55, cd: 0.5 })
  expect(fight(1.2).cr).toBeCloseTo(1)
  // 25% too much
  expect(fight(1.2).cd).toBeCloseTo(1)
})
it('gives the values without an Eidolon to the Path that ascends', () => {
  const bonuses = (id: string, desc: string, params: number[][]): BenchBonus[] =>
    hsrBench(
      {
        ...files,
        characters: { '1': { ...files.characters['1'], skills: ['101', id] } },
        character_skills: { ...files.character_skills, [id]: skill(id, 'Talent', desc, params) }
      },
      '1'
    ).talents.flatMap((t) => t.bonuses)
  const two = [
    [0.15, 0, 0, 0, 0.5],
    [0.2, 0, 0, 0, 1.2]
  ]
  const own = bonuses('150129', 'Ignores #1[i]% of DEF, #5[i]% more.', two)
  expect(own.map((x) => [x.stat, x.values])).toEqual([
    ['final', [0.5]],
    ['shred', [0.15]]
  ])
})
it('reads by hand only the sentence it knows', () => {
  const of = (desc: string): BenchBonus[] =>
    bonusesOf(text(desc, [0.35]), '1104103', SAID['1104103']).bonuses
  expect(of("Gepard's ATK increases by #1[i]% of his current DEF.")).toMatchObject([
    { stat: 'atk', values: [0.35], of: 'def' }
  ])
  expect(of('Gepard sings.')).toEqual([])
})
it('opens a build saved before the Elation Skill had a level', () => {
  const levels: Partial<BenchBuild['levels']> = { ...bare().levels }
  delete levels.elation
  expect(BenchBuildSchema.parse({ ...bare(), levels }).levels.elation).toBe(10)
})
it('counts every enemy, Eidolons, ranks and bonuses switched off', () => {
  const b = bare()
  const all = (x: BenchBuild): number => calculate(bench, x).moves[1].all
  expect(all({ ...b, enemies: 3 })).toBeCloseTo(all(b) * 3)
  expect(calculate(bench, { ...b, eidolon: 1 }).fight.cd).toBeCloseTo(1)
  expect(calculate(bench, { ...b, eidolon: 1 }).menu.cd).toBeCloseTo(0.5)
  expect(calculate(bench, { ...b, rank: 2 }).menu.atk).toBeCloseTo(1400)
  expect(calculate(bench, { ...b, locked: ['202'] }).menu.atk).toBeCloseTo(1200)
  const id = bench.traces[1].bonuses[0].id
  expect(calculate(bench, { ...b, counts: { [id]: 0 } }).fight.dmg).toBeCloseTo(0.1)
  expect(leftOf(bench, b).every((l) => l.text.length > 0)).toBe(true)
})
it('says which substat is worth more', () => {
  const worth = rollsWorth(bench, { ...bare(), uses: { '101': 1 } })
  expect(worth.map((w) => [w.field, w.gain > 0])).toEqual([
    ['CriticalChanceBase', true],
    ['HPAddedRatio', false]
  ])
})
it('begins from the recommended build', () => {
  const page = {
    weapons: ['Best: Cone'],
    sets: ['Pair (4 pcs)'],
    planars: ['Orbit'],
    mainStats: {
      Body: 'CRIT DMG / ATK%',
      Feet: 'SPD',
      'Planar Sphere': 'Ice DMG',
      'Link Rope': 'Energy'
    },
    subStats: ['CRIT Rate']
  } as unknown as Build
  const b = startBuild(bench, page)
  expect(() => BenchBuildSchema.parse(b)).not.toThrow()
  expect(b).toMatchObject({ cone: '5', sets: ['7', '7'], planar: '8', uses: { '1102': 3 } })
  expect(Object.values(b.mains).slice(2)).toEqual([
    'CriticalDamageBase',
    'SpeedDelta',
    'IceAddedRatio',
    'SPRatioBase'
  ])
})
it('begins from the account, with a relic missing and a trace locked', () => {
  const stat = (field: string, display: string, value?: number): unknown => ({
    field,
    name: field,
    display,
    ...(value !== undefined && { value })
  })
  const mine = {
    id: '1',
    level: 80,
    rank: 2,
    lightCone: { name: 'Cone', level: 80, rank: 2, icon: '' },
    relics: [
      { main: stat('atk', '100', 100), subs: [stat('crit_rate', '5.1%', 0.0512)] },
      { main: stat('spd', '25'), subs: [stat('crit_rate', '2.0%')] }
    ],
    sets: [{ name: 'Pair', num: 2 }],
    traces: { '201': 1, '202': 1, '203': 0 }
  } as unknown as ShowcaseCharacter
  const b = accountBuild(bench, mine)
  expect(() => BenchBuildSchema.parse(b)).not.toThrow()
  expect(b).toMatchObject({ sets: ['7', ''], planar: '', locked: ['203'], rank: 2, eidolon: 2 })
  expect(b.mainValues).toMatchObject({ head: 0, hands: 100, body: 0, feet: 25, rope: 0 })
  expect(b.subs.CriticalChanceBase).toBeCloseTo(0.0712)
  const { menu } = calculate(bench, b)
  expect([menu.atk, menu.spd].map((n) => Number(n.toFixed(3)))).toEqual([1500, 125])
})

it('counts a bonus only for the kind of attack named before it', () => {
  expect(brief('Basic ATK deals 40% more DMG to Slowed enemies.')).toEqual([['dmg', 0.4, 'basic']])
  expect(brief('After using Skill, deals 20% more DMG.')).toEqual([['dmg', 0.2]])
})
it('starts switched off what lasts one attack or needs what the character has not', () => {
  const cone = (desc: string, type = 'BPSkill', more = ''): number | undefined => {
    const changed = structuredClone(files)
    changed.light_cone_ranks['5'] = { desc, params: [[]], properties: [[]] }
    changed.character_skills['1102'].type = type
    changed.character_skills['1102'].desc += more
    return hsrBench(changed, '1').cones[0].bonuses[0]?.start
  }
  expect(cone('CRIT Rate increases by 60% until the end of their first attack.')).toBe(0)
  expect(cone('When an enemy target gets defeated, increases CRIT DMG by 12%.')).toBe(0)
  const memo = "While the wearer's memosprite is on the field, increases CRIT DMG by 12%."
  expect(cone(memo)).toBe(0)
  expect(cone(memo, 'MemospriteSkill')).toBe(1)
  const summon = 'When a target summoned by the wearer is on the field, CRIT DMG increases by 32%.'
  expect(cone(summon)).toBe(0)
  expect(cone(summon, 'BPSkill', ' Summons a cat.')).toBe(1)
  expect(cone("Increases the wearer's CRIT DMG by 12%.")).toBe(1)
})
it('counts Super Break as the break without the element and the size of the bar', () => {
  const b = { ...bare(), toughness: 40, broken: true }
  const r = calculate(bench, b)
  // Ice counts 1 and a bar of 40 is worth 1.5
  expect(superBreakOf(bench, b, r, 20)).toBeCloseTo(((r.weaknessBreak ?? 0) / 1.5) * 2, 4)
})
