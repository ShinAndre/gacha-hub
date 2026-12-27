import { expect, it } from 'vitest'
import {
  alliesOf,
  atkUp,
  blowsOf,
  hitOn,
  measure,
  partOf,
  timesIn
} from '../../../src/main/providers/ranking/ak'

type Operator = Parameters<typeof measure>[0]
type Level = NonNullable<Parameters<typeof measure>[1]>
const pairs = (o: Record<string, number>): { key: string; value: number }[] =>
  Object.entries(o).map(([key, value]) => ({ key, value }))
const data = {
  maxHp: 2000,
  atk: 1000,
  def: 400,
  magicResistance: 0,
  blockCnt: 1,
  attackSpeed: 100,
  baseAttackTime: 1,
  respawnTime: 70
}
const operator = (over: Partial<Operator> = {}): Operator => ({
  name: 'Test',
  description: 'Deals <@ba.kw>Arts damage</>',
  profession: 'CASTER',
  subProfessionId: 'corecaster',
  trait: null,
  phases: [{ attributesKeyFrames: [{ data }] }],
  favorKeyFrames: null,
  talents: [],
  skills: [],
  ...over
})
const level = (description: string, numbers: Record<string, number>, over = {}): Level => ({
  description,
  skillType: 'MANUAL',
  durationType: 'NONE',
  duration: 20,
  spData: { spType: 'INCREASE_WITH_TIME', spCost: 20, initSp: 0 },
  blackboard: pairs(numbers),
  ...over
})

it('reads the blows of a sentence', () => {
  expect(
    blowsOf(
      'Shoots <@ba.vup>{attack@times}</> times in a row, dealing {attack@atk_scale:0%} of ATK damage',
      [...pairs({ 'attack@times': 4, 'attack@atk_scale': 1.25 })]
    )
  ).toEqual([{ scale: 1.25, how: 'attack', every: 1, times: 4 }])
  expect(
    blowsOf(
      'Immediately deals {a.atk_scale:0%} ATK as Arts damage twice; then deals {atk_scale:0%} ATK as True damage every {interval} seconds',
      pairs({ 'a.atk_scale': 1.65, atk_scale: 0.7, interval: 0.5 })
    )
  ).toEqual([
    { scale: 1.65, kind: 'arts', how: 'once', every: 1, times: 2 },
    { scale: 0.7, kind: 'true', how: 'steady', every: 0.5, times: 1 }
  ])
  // a bonus is no blow
  expect(blowsOf('ATK +{atk:0%}, DEF +{def:0%}', pairs({ atk: 1, def: 1 }))).toEqual([])
})
it('reads bonuses, times and how often a talent works', () => {
  expect(atkUp('ATK +{atk:0%}', pairs({ atk: 1.2 }))).toBe(1.2)
  expect(
    atkUp('gives ATK +{thunder_atk:0%} (stacks up to 25 times)', pairs({ thunder_atk: 0.1 }))
  ).toBeCloseTo(1.5)
  expect(timesIn('attacks hit 3 times in a row')).toBe(3)
  expect(timesIn('attacks deal damage twice')).toBe(2)
  expect(timesIn('Can only be used 3 times per deployment')).toBe(1)
  expect(timesIn('stacks up to 4 times')).toBe(1)
  expect(partOf('ATK +12% when this unit is in the squad')).toBe(1)
  expect(partOf('When HP is below 50%, ATK +20%')).toBe(0.5)
  expect(alliesOf('ATK +12%')).toBe(0)
  expect(alliesOf('All [Caster] Operators have ATK +16%')).toBe(0.4)
  expect(alliesOf('DEF of allies within range +65')).toBe(1)
  expect(alliesOf('a random ally gains ATK +10%')).toBe(0.3)
})
it('counts DEF, RES and the least a hit deals', () => {
  const sharp = { pierce: 0, pierceFlat: 0, resPierce: 0 }
  const none = { def: 0, defFlat: 0, res: 0, more: 1 }
  // against 200, 600 and 1100 DEF
  expect(hitOn(1000, 'physical', sharp, none)).toBeCloseTo((800 * 400 * 50) ** (1 / 3))
  // against 0, 20 and 50 RES
  expect(hitOn(1000, 'arts', sharp, none)).toBeCloseTo((1000 * 800 * 500) ** (1 / 3))
  expect(hitOn(1000, 'true', sharp, none)).toBeCloseTo(1000)
  expect(hitOn(1000, 'true', sharp, { ...none, more: 1.5 })).toBeCloseTo(1500)
})
it('measures the damage in a wave and over a stage', () => {
  const each = (1000 * 800 * 500) ** (1 / 3)
  // twice the ATK for 20 of 40 seconds: the wave is all of it, the stage three quarters
  const m = measure(operator(), level('ATK +{atk:0%}', { atk: 1 }), null, null)
  expect(m.damage).toBeCloseTo(Math.log(Math.sqrt(2 * each * 1.5 * each)))
  // the same for ever
  const longer = measure(
    operator(),
    level('ATK +{atk:0%}. Unlimited duration', { atk: 1 }, { duration: -1 }),
    null,
    null
  )
  expect(longer.damage).toBeGreaterThan(m.damage)
  // to be used twice in a stage
  const few = measure(
    operator(),
    level('ATK +{atk:0%}. Can only be used 2 times', { atk: 1, skill_max_trigger_time: 2 }),
    null,
    null
  )
  expect(few.damage).toBeLessThan(m.damage)
})
it('an interval above 0 that is said to be shorter is a part of what it was', () => {
  const faster = level('Attack Interval reduces dramatically', { base_attack_time: 0.5 })
  const slower = level('Attack Interval increases', { base_attack_time: 0.5 })
  const [a, b] = [faster, slower].map((l) => measure(operator(), l, null, null).damage)
  expect(a).toBeGreaterThan(b)
})
it('a module changes a talent and the numbers of the operator', () => {
  const o = operator({
    talents: [{ candidates: [{ description: 'ATK +10%', blackboard: pairs({ atk: 0.1 }) }] }]
  })
  const candidate = {
    talentIndex: 0,
    upgradeDescription: 'ATK +20%',
    blackboard: pairs({ atk: 0.2 })
  }
  const module = {
    phases: [
      {
        attributeBlackboard: pairs({ atk: 100 }),
        parts: [
          {
            overrideTraitDataBundle: { candidates: null },
            addOrOverrideTalentDataBundle: { candidates: [candidate] }
          }
        ]
      }
    ]
  }
  const skill = level('Block +1', {})
  const gain = measure(o, skill, module, null).damage - measure(o, skill, null, null).damage
  expect(gain).toBeCloseTo(Math.log((1100 * 1.2) / (1000 * 1.1)))
})
it('Deployment Points and help', () => {
  const vanguard = operator({ profession: 'PIONEER', subProfessionId: 'bearer' })
  const flag = level('Stops attacking and recovers {value} DP over the skill duration', {
    value: 16
  })
  // 16 in 40 seconds
  expect(measure(vanguard, flag, null, null).dp).toBeCloseTo(4)
  const all = level('All allies within range ATK +{atk:0%}', { atk: 0.5 })
  const own = level('ATK +{atk:0%}', { atk: 0.5 })
  expect(measure(operator(), all, null, null).help).toBeGreaterThan(0.1)
  expect(measure(operator(), own, null, null).help).toBe(0)
})
