import { expect, it } from 'vitest'
import {
  fight,
  helpOf,
  moveOf,
  plain,
  rankZzz,
  readGains,
  zzzTexts,
  type Agent,
  type Words
} from '../../../src/main/providers/ranking/zzz'

const row = (times: number, more: object = {}): never =>
  ({
    DamagePercentage: times,
    DamagePercentageGrowth: 0,
    StunRatio: 1,
    StunRatioGrowth: 0,
    SpRecovery: 0,
    FeverRecovery: 2270,
    AttributeInfliction: 0,
    ...more
  }) as never
const agent = (over: Partial<Agent> = {}): Agent => ({
  id: '1',
  attribute: 'fire',
  specialty: 'attack',
  stats: {
    atk_base: 100,
    atk_growth: 10,
    def_base: 50,
    def_growth: 5,
    hp_base: 600,
    hp_growth: 80,
    anomMas: 90,
    anomProf: 90,
    impact: 100,
    enerRegen: 1.2
  },
  promotionStats: [{ atk: 0 }, { atk: 200 }],
  coreStats: [{ atk: 0 }, { atk: 75 }],
  skillParams: {
    basic: { Hit: [row(1)] },
    dodge: {},
    special: { EXBlow: [row(8)] },
    chain: { ChainAttack: [row(10)], UltimateEnd: [row(30, { FeverRecovery: 0 })] },
    assist: {}
  },
  ...over
})
const words = (core = '', ability = ''): Words => ({
  name: 'Tess',
  core: { desc: ['only the last level counts, ATK increases by 900%.', core] },
  ability: { desc: { 0: ability } }
})

it('texts lose their marks and have their sums done', () => {
  expect(plain('up to <ct color=#FFF>{CAL:18*10,1,2}%</ct>, 1,200 ATK')).toBe(
    'up to 180%, 1200 ATK'
  )
  expect(plain('{CAL:13+AvatarSkillLevel(1)*0.8,1,2}%')).toBe('22.6%')
  expect(plain('{CAL:0.34+AvatarSkillLevel(1)*0.03,100,2}%')).toBe('70%')
})
it('reads who gains what', () => {
  const one = (text: string, helper = false): object =>
    readGains(text, { self: 'Tess', helper }).gains[0]
  expect(one("Tess' CRIT Rate increases by 25%.")).toMatchObject({ stat: 'critRate', team: false })
  expect(one("The target's DEF is reduced by 40% for 30s.")).toMatchObject({
    stat: 'def',
    amount: 0.4 * 0.9,
    team: true
  })
  // to get past the DEF is only for who does it
  expect(one("Tess' attacks ignore 20% of the enemy's DEF.")).toMatchObject({ team: false })
  expect(one('Tess deals 35% more DMG to Stunned enemies.')).toMatchObject({
    amount: 0.35 * 0.4 * 0.9
  })
  // without an owner it is for the others when that is what the agent is there for
  expect(one('CRIT DMG increases by 20%.', true)).toMatchObject({ team: true })
  expect(one('CRIT DMG increases by 20%.')).toMatchObject({ team: false })
})
it('takes the most there can be of what grows', () => {
  const { gains } = readGains(
    "The squad's ATK increases. The increase is equal to 35% of Tess' initial ATK, up to a maximum of 1,200."
  )
  expect(gains).toMatchObject([{ stat: 'atk', amount: 1200 * 0.9, percent: false, team: true }])
  const stacks = readGains(
    "Tess applies 5 stacks of Subjugation to the enemy, stacking up to 20 times. Each stack of Subjugation increases the target's Stun DMG Multiplier by 4%."
  ).gains
  expect(stacks).toMatchObject([{ stat: 'stunned', amount: 0.8 * 0.9, team: true }])
})
it('an effect the squad has is known by its name later on', () => {
  const { gains } = readGains(
    'All squad members gain Nursery Rhyme. While in Nursery Rhyme, DMG dealt increases by 20% for 12s.',
    { self: 'Tess' }
  )
  expect(gains).toMatchObject([{ stat: 'dmg', amount: 0.2 * 0.9, team: true }])
})
it('hits on their own come as often as they can', () => {
  // 350% every 1.5 s, for 45 s
  expect(readGains('It deals Fire DMG equal to 350% of her ATK. x').strikes).toMatchObject([
    { times: 17.5 }
  ])
  expect(
    readGains('It deals Fire DMG equal to 350% of her ATK, once every 1.5s.').strikes[0].times
  ).toBeCloseTo(3.5 * 30)
})
it('adds the hits of a skill, and takes the strongest of its charges', () => {
  expect(moveOf([row(1), row(2)], ['1st-Hit ', '2nd-Hit ']).times).toBe(3)
  expect(moveOf([row(1), row(5), row(9)], ['Slash ', 'Level One ', 'Level Two ']).times).toBe(10)
  // a cost is not a hit
  expect(moveOf([row(3)], ['Energy Cost ', ' ']).times).toBe(3)
})
it('a team with 3000 ATK hits 40% harder with 1200 more', () => {
  const gain = {
    stat: 'atk',
    amount: 1200,
    percent: false,
    team: true,
    tags: [],
    narrow: false
  } as const
  expect(helpOf([{ ...gain, tags: [] }])).toBeCloseTo(0.4)
  expect(helpOf([{ ...gain, tags: [], team: false }])).toBe(0)
})
it('what the agent gains makes it stronger', () => {
  const plainOne = fight(agent(), words()).damage
  const more = fight(agent(), words('DMG increases by 100%.')).damage
  // from 1.4 to 2.3, but what anomalies there are gain with it too
  expect(more - plainOne).toBeCloseTo(Math.log(2.3 / 1.4))
  expect(fight(agent(), words('Tess ignores 30% of DEF.')).damage).toBeGreaterThan(plainOne)
})
it('ranks each in its role and asks for the texts of all', () => {
  const numbers = JSON.stringify({
    char: {
      A: agent(),
      B: agent({ id: '2', specialty: 'support' }),
      C: agent({ id: '3' })
    }
  })
  expect(zzzTexts(numbers, 'x/')).toEqual([
    'x/char_A_gen.json',
    'x/char_B_gen.json',
    'x/char_C_gen.json'
  ])
  const list = rankZzz([
    numbers,
    ...[words(), words(), words('DMG increases by 50%.')].map((w) => JSON.stringify(w))
  ])
  expect(list.map((x) => [x.id, x.mode])).toEqual([
    ['1', 'DPS'],
    ['2', 'Support'],
    ['3', 'DPS']
  ])
  expect(list[2].score).toBeGreaterThan(list[0].score)
})
