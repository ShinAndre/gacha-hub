import { expect, it } from 'vitest'
import { heroStats, play, rankOp, reach } from '../../../src/main/providers/ranking/op'

type Hero = Parameters<typeof play>[0]
type Skills = Parameters<typeof play>[1]
type Buffs = Parameters<typeof play>[3]
type Effect = Buffs['buffs'][string][number]

const hero: Hero = {
  class: 'CCT_ATTACKER',
  subClass: 'ATTACKER',
  element: 'CET_FIRE',
  baseStats: {
    HP: { max: 3000 },
    Speed: { max: 120 },
    Atk: { max: 900 },
    Def: { max: 300 },
    CriticalRate: { max: 50 },
    CriticalDMGRate: { max: 1500 }
  },
  evolution: [{ rewards: [{ stat: 'ST_ATK', value: 100 }] }],
  skills: [{ id: '1' }, { id: '2' }, { id: '3' }]
}
const skills = (first: Partial<Skills[string]> = {}, buffIds: string[] = []): Skills => {
  const of = (
    type: string,
    damageFactor: number,
    cool: number,
    ids: string[] = []
  ): Skills[string] => ({
    type,
    subType: 'ACTIVE',
    targetTeamType: 'ENEMY',
    rangeType: 'SINGLE',
    levels: [{ damageFactor, buffIds: ids, cool }]
  })
  return {
    '1': { ...of('SKT_FIRST', 1000, 0, buffIds), ...first },
    '2': of('SKT_SECOND', 1000, 3),
    '3': of('SKT_ULTIMATE', 1000, 4)
  }
}
const effect = (over: Partial<Effect>): Effect => ({
  type: 'BT_STAT',
  targetType: 'ME',
  createRate: 1000,
  createType: 'SKILL_FINISH',
  callerSkillType: 'SKT_ALL',
  ...over
})
const parts = (
  over: Partial<Effect> | null,
  foes: 1 | 4 = 1,
  first = {}
): ReturnType<typeof play> =>
  play(
    hero,
    skills(first, over ? ['x'] : []),
    [],
    { buffs: over ? { x: [effect(over)] } : {}, groups: {}, tooltipGroups: {} },
    { gear: 'atk', foes, burst: 0 }
  )
const times = (a: number, b: number): number => Math.exp(a - b)

it('gives every hero the same equipment on top of its own numbers', () => {
  expect(heroStats(hero, 'atk').ST_ATK).toBeCloseTo((900 + 100) * 1.3 * 2.2 + 700)
  expect(heroStats(hero, 'def').ST_ATK).toBeCloseTo((900 + 100) * 1.3 * 1.4 + 300)
  expect(heroStats(hero, 'atk').ST_SPEED).toBe(150)
})
it('one plain attack each turn follows the damage formula', () => {
  // 14 turns, and three times all of them strike together; 55% of the hits are critical, for twice the damage; 1500 DEF let two fifths through
  expect(Math.exp(parts(null).damage)).toBeCloseTo((3560 * 0.4 * (0.55 * 2 + 0.45) * 17) / 14, 3)
})
it('counts bonuses the way the game adds them up', () => {
  const plain = parts(null).damage
  const always = { createType: 'PASSIVE', turnDuration: -1 }
  // ATK multiplies, more damage is added to the critical rate: 1.55 + 0.31
  expect(
    times(parts({ ...always, stat: 'ST_ATK', applyingType: 'OAT_RATE', value: 300 }).damage, plain)
  ).toBeCloseTo(1.3)
  expect(times(parts({ ...always, type: 'BT_DMG', value: 310 }).damage, plain)).toBeCloseTo(1.2)
  // all DEF ignored: 1 in place of 0.4
  expect(
    times(
      parts({ ...always, stat: 'ST_PIERCE_POWER_RATE', applyingType: 'OAT_ADD', value: 1000 })
        .damage,
      plain
    )
  ).toBeCloseTo(2.5)
})
it('a bonus against bosses is worth nothing against many', () => {
  const only = { createType: 'PASSIVE', turnDuration: -1, type: 'BT_DMG_TO_BOSS', value: 500 }
  expect(parts(only, 1).damage).toBeGreaterThan(parts(null, 1).damage)
  expect(parts(only, 4).damage).toBeCloseTo(parts(null, 4).damage)
})
it('an attack on all counts more against four, and the same against one', () => {
  const all = { rangeType: 'ALL' }
  expect(parts(null, 1, all).damage).toBeCloseTo(parts(null, 1).damage)
  expect(parts(null, 4, all).damage).toBeGreaterThan(parts(null, 4).damage)
})
it('what helps the others counts for the hero', () => {
  const lasting = { stat: 'ST_ATK', applyingType: 'OAT_RATE', value: 300, turnDuration: 2 }
  const own = parts(lasting)
  const team = parts({ ...lasting, targetType: 'MY_TEAM' })
  expect(team.damage).toBeGreaterThan(own.damage)
  // an effect that never lands is worth nothing
  expect(parts({ ...lasting, createRate: 0 }).damage).toBeCloseTo(parts(null).damage)
})
it('healing, and what the enemies do less, is what keeps the team alive', () => {
  const none = parts(null).shelter
  expect(none).toBeCloseTo(0)
  const heal = { type: 'BT_HEAL_BASED_TARGET', targetType: 'MY_TEAM', stat: 'ST_HP', value: 200 }
  expect(parts(heal).shelter).toBeGreaterThan(none)
  const weaker = {
    targetType: 'ENEMY',
    stat: 'ST_ATK',
    applyingType: 'OAT_RATE',
    value: -300,
    turnDuration: 2
  }
  expect(parts(weaker).shelter).toBeGreaterThan(none)
})
it('knows who an effect is for', () => {
  expect(reach('ME')).toEqual({ me: 1, allies: 0, dealers: 0 })
  expect(reach('MY_TEAM')).toEqual({ me: 1, allies: 3, dealers: 2 })
  expect(reach('MY_TEAM_HIGHEST_ATK')).toEqual({ me: 0, allies: 1, dealers: 1 })
  expect(reach('ENEMY_TEAM')).toEqual({ me: 0, allies: 0, dealers: 0 })
})
it('ranks by task and says who has rules of its own', () => {
  const name = (en: string): object => ({ name: { en }, nickname: { en: '' } })
  const heroes = {
    characters: { 7: { ...hero, skills: [{ id: 'a' }] }, 8: { ...hero, skills: [{ id: 'b' }] } },
    skills: {
      a: { ...skills()['1'], levels: [{ damageFactor: 2000, buffIds: ['odd'], cool: 0 }] },
      b: skills()['1']
    }
  }
  const effects = {
    buffs: { odd: [effect({ type: 'BT_2000094' })] },
    groups: {},
    tooltipGroups: {}
  }
  const list = rankOp(
    [
      heroes,
      effects,
      { pieces: {}, optionGroups: {} },
      { strong: '7', weak: '8', gone: '9' },
      { 7: name('Strong'), 8: name('Weak') }
    ].map((x) => JSON.stringify(x))
  )
  expect(list.map((x) => [x.id, x.name, x.mode, Boolean(x.doubt)])).toEqual([
    ['strong', 'Strong', 'DPS', true],
    ['weak', 'Weak', 'DPS', false]
  ])
  expect(list[0].score).toBeGreaterThan(list[1].score)
})
