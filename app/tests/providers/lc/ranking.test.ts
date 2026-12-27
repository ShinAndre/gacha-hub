import { expect, it } from 'vitest'
import {
  fight,
  givesOf,
  rankLc,
  wordsOf,
  type Identity,
  type Rule
} from '../../../src/main/providers/ranking/lc'

const coin = (...effects: Rule[]): { effects: Rule[] } => ({ effects })
const identity = (over: Partial<Identity> = {}): Identity => ({
  name: 'Test',
  skills: (['S1', 'S2', 'S3'] as const).map((slot) => ({ slot, coins: [coin(), coin()] })),
  ...over
})
/** The same skill in all three places. */
const only = (skill: Partial<Identity['skills'][number]>): Identity =>
  identity({
    skills: (['S1', 'S2', 'S3'] as const).map((slot) => ({
      slot,
      coins: [coin(), coin()],
      ...skill
    }))
  })

it('reads what is only told in words', () => {
  expect(wordsOf('Deal +30% damage')).toMatchObject({ damage: 0.3 * 0.9, power: 0 })
  // as much as it can be, for as often as it is true
  expect(wordsOf('Deal +2% damage for every Poise on self (max 40%)').damage).toBeCloseTo(
    0.4 * 0.55
  )
  expect(wordsOf('At 6+ Poise, Coin Power +1').power).toBeCloseTo(0.55)
  expect(wordsOf('[On Use] Clash Power +2').clash).toBeCloseTo(1.8)
  expect(wordsOf('Heal 10 SP').sp).toBeCloseTo(9)
  expect(wordsOf('External effects cannot trigger this Skill to be Reused').reuse).toBe(0)
  expect(wordsOf('takes -10% damage').damage).toBe(0)
})
it('reads what is handed to the others', () => {
  expect(givesOf('Give 1 Poise Potency to 1 ally (max 5 times)')).toBeCloseTo(3.5)
  expect(givesOf('apply 2 Haste to all allies next turn')).toBeCloseTo(2.8)
  expect(givesOf('Apply 3 Burn to 1 ally')).toBe(0)
})
it('a clash is won by its roll, coins and heads together', () => {
  // turn 1: 4 + 2 coins of 4 with 65% heads
  const plain = fight(only({}))
  expect(plain.clash).toBeGreaterThan(4 + 8 * 0.65)
  expect(plain.clash).toBeLessThan(4 + 8 * 0.95)
  expect(fight(only({ basePower: 6 })).clash - plain.clash).toBeGreaterThan(2)
  const more: Rule = {
    trigger: 'onUse',
    actions: [{ kind: 'mod', who: 'self', stat: 'clashPower', amount: { base: 3 } }]
  }
  const clashes = fight(only({ effects: [more] }))
  expect(clashes.clash).toBeGreaterThan(plain.clash + 2.9)
})
it('more power, more damage and more enemies are worth more', () => {
  const plain = fight(only({})).damage
  const mod = (stat: string | undefined, base: number): number =>
    fight(
      only({
        effects: [
          { trigger: 'always', actions: [{ kind: 'mod', who: 'self', stat, amount: { base } }] }
        ]
      })
    ).damage
  // without a stat it is damage: half as much again
  expect(mod(undefined, 50) - plain).toBeCloseTo(Math.log(1.5))
  expect(mod('coinPower', 1)).toBeGreaterThan(plain)
  expect(fight(only({ atkWeight: 3 })).damage - plain).toBeCloseTo(Math.log(1.6))
})
it('a condition counts as far as it is met', () => {
  const at = (value: number): number =>
    fight(
      only({
        basePower: 14,
        effects: [
          {
            trigger: 'always',
            conditions: [
              { kind: 'compare', who: 'self', q: { kind: 'statusPotency', status: 'POISE' }, value }
            ],
            actions: [{ kind: 'mod', who: 'self', amount: { base: 100 } }]
          }
        ],
        coins: [
          coin({
            trigger: 'onHit',
            actions: [
              {
                kind: 'inflict',
                who: 'self',
                status: 'POISE',
                potency: { base: 2 },
                amount: { base: 2 }
              }
            ]
          })
        ]
      })
    ).damage
  expect(at(3)).toBeGreaterThan(at(12))
  expect(at(12)).toBeGreaterThan(at(90))
})
it('poise goes when its count does', () => {
  // one count is gone by the end of the turn, two are left with one
  const crits = (count: number): number =>
    fight(
      only({
        effects: [
          {
            trigger: 'onUse',
            perEncounter: 1,
            actions: [
              {
                kind: 'inflict',
                who: 'self',
                status: 'POISE',
                potency: { base: 10 },
                amount: { base: count }
              }
            ]
          }
        ]
      })
    ).damage
  expect(crits(8)).toBeGreaterThan(crits(1))
})
it('statuses left on the enemy count for the team', () => {
  const plain = fight(only({})).damage
  const leaves = (status: string): number =>
    fight(
      only({
        coins: [
          coin({
            trigger: 'onHit',
            actions: [{ kind: 'inflict', status, potency: { base: 3 }, amount: {} }]
          }),
          coin()
        ]
      })
    ).damage
  expect(leaves('RUPTURE')).toBeGreaterThan(leaves('TREMOR'))
  expect(leaves('TREMOR')).toBeGreaterThan(plain)
})
it('HP and what hurts less make it last', () => {
  const plain = fight(identity()).tough
  expect(fight(identity({ hp: 460 })).tough - plain).toBeCloseTo(Math.log(2))
  expect(
    fight(identity({ resist: { SLASH: 0.5, PIERCE: 0.5, BLUNT: 0.5 } })).tough
  ).toBeGreaterThan(plain)
})
it('leaves out those without numbers and finds them by the address of the roster', () => {
  const list = rankLc([
    JSON.stringify([
      { ...only({}), name: 'Lobotomy E.G.O::Hornet【Alteration】Meursault' },
      { ...only({ basePower: 9 }), name: 'Öufi Assoc. South Section 3 Heathcliff' },
      { ...only({ basePower: 0, coinPower: 0 }), name: 'Not yet' }
    ])
  ])
  expect(list.map((x) => x.id)).toEqual([
    'lobotomy-e-g-o-hornetalterationmeursault',
    'oufi-assoc-south-section-3-heathcliff'
  ])
  expect(list[1].score).toBeGreaterThan(list[0].score)
})
