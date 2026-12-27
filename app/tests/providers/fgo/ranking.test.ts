import { expect, it } from 'vitest'
import { critOf, helpOf, moreGauge } from '../../../src/main/providers/ranking/fgo'

type Servant = Parameters<typeof helpOf>[0]
const func = (
  funcType: string,
  funcTargetType: string,
  svals: object,
  buff?: string,
  more: object = {}
): object => ({
  funcType,
  funcTargetType,
  functvals: [],
  funcquestTvals: [],
  buffs: buff
    ? [{ type: buff, name: buff, detail: '', ckSelfIndv: [], ckOpIndv: [], ...more }]
    : [],
  svals: [{ Rate: 1000, ...svals }]
})
const servant = (functions: object[], over: object = {}): Servant =>
  ({
    skills: [{ num: 1, priority: 1, coolDown: [6], functions }],
    noblePhantasms: [],
    cards: [],
    hitsDistribution: {},
    starGen: 0,
    ...over
  }) as unknown as Servant

it('counts what an ally gains', () => {
  // 20% ATK for 3 turns of 6: up for all of a short fight, for half of a long one
  const atk = func('addStateShort', 'ptAll', { Value: 200, Turn: 3 }, 'upAtk')
  expect(helpOf(servant([atk]), 1)).toBeCloseTo(Math.log(1.75 / 1.6))
  // 50% of the gauge, used again after five of the six turns
  const gauge = func('gainNp', 'ptOne', { Value: 5000 })
  expect(helpOf(servant([gauge]), 1)).toBeCloseTo(0.9 * 0.5 * (0.6 + 0.4 * (5 / 6)))
  // only one colour of card counts
  const card = (name: string): object =>
    func('addStateShort', 'ptAll', { Value: 300, Turn: 3 }, 'upCommandall', {
      ckSelfIndv: [{ id: 1, name }]
    })
  expect(helpOf(servant([card('cardArts'), card('cardQuick')]), 1)).toBeCloseTo(
    Math.log((1.7 + 0.225) / 1.7)
  )
  expect(helpOf(servant([func('addStateShort', 'self', { Value: 900 }, 'upAtk')]), 1)).toBe(0)
})
it('finds NP gauge that comes later', () => {
  expect(
    moreGauge(servant([func('addStateShort', 'self', { Value: 1000, Turn: 5 }, 'regainNp')]))
  ).toBeCloseTo(0.3)
  expect(moreGauge(servant([func('gainNpFromTargets', 'self', { Value: 1000 })]))).toBeCloseTo(0.3)
  const changing = servant([], {
    skills: [
      {
        num: 3,
        priority: 1,
        coolDown: [5],
        functions: [func('transformServant', 'self', {}), func('gainNp', 'self', { Value: 10000 })]
      },
      { num: 3, priority: 2, coolDown: [5], functions: [] }
    ]
  })
  expect(moreGauge(changing)).toBe(1)
})
it('counts its critical hits', () => {
  expect(critOf(servant([]), {})).toBeCloseTo(0.3)
  const kit = [
    func('gainStar', 'self', { Value: 30 }),
    func('addStateShort', 'self', { Value: 100, Turn: 3 }, 'upCriticalrate'),
    func('addStateShort', 'self', { Value: 5000, Turn: 3 }, 'upStarweight')
  ]
  expect(critOf(servant(kit), {})).toBeCloseTo(0.3 + 0.1 + 0.1 + 0.2)
  const quick = servant([], { cards: ['3'], hitsDistribution: { 3: [50, 50] }, starGen: 200 })
  expect(critOf(quick, { 3: { adjustCritical: 800 } })).toBeCloseTo(0.3 + 0.012)
})
