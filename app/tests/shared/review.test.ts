import { expect, it } from 'vitest'
import { reviewOf } from '../../src/shared/review'
import type { TierList } from '../../src/shared/types'

const list = (source: string, tiers: string[], over: Partial<TierList> = {}): TierList => ({
  game: 'hsr',
  source,
  sourceUrl: 'https://x.test',
  modes: [
    {
      mode: 'DPS',
      tiers: ['SS', 'S', 'A', 'B', 'C', 'D'],
      entries: tiers.map((tier, i) => ({ characterId: `${i}`, sourceName: `N${i}`, tier }))
    }
  ],
  ...over
})
const own = (tiers: string[]): TierList =>
  list('Gacha Hub', tiers, { experimental: { about: [], basis: '' } })
const EIGHT = ['SS', 'S', 'S', 'A', 'A', 'B', 'B', 'C']

it('the same order agrees in full', () => {
  expect(reviewOf(own(EIGHT), [list('Beebom', EIGHT)])).toEqual([
    { mode: 'DPS', agreement: 1, compared: 8, strays: [] }
  ])
})
it('finds who stands far from the published lists', () => {
  const theirs = ['C', ...EIGHT.slice(1, -1), 'SS']
  const [review] = reviewOf(own(EIGHT), [list('Beebom', theirs), own(EIGHT)])
  expect(review.strays.map((s) => [s.name, s.tier, s.gap, s.others])).toEqual([
    ['N0', 'SS', 1, [{ source: 'Beebom', tier: 'C' }]],
    ['N7', 'C', -1, [{ source: 'Beebom', tier: 'SS' }]]
  ])
  // 25 pairs they tell apart: 13 with one of the two, all of them the other way round
  expect(review.agreement).toBeCloseTo(12 / 25)
})
it('says nothing with few characters in common', () => {
  expect(reviewOf(own(EIGHT), [list('Beebom', EIGHT.slice(0, 5))])).toEqual([])
  expect(reviewOf(own(EIGHT), [])).toEqual([])
})
