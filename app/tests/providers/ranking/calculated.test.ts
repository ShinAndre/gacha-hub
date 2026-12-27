import { expect, it, vi } from 'vitest'
import {
  calculatedList,
  printOf,
  readCalculated,
  type Calculation,
  type Scored
} from '../../../src/main/providers/ranking/calculated'
import { CALCULATIONS } from '../../../src/main/providers/ranking/calculations'
import { RANKERS } from '../../../src/main/providers/ranking/rankers'
import { providersFor } from '../../../src/main/providers/registry'
import { TierListSchema } from '../../../src/shared/schemas'
import { KNOWN_SOURCES } from '../../../src/shared/sources'

const calculation: Calculation = {
  game: 'ak',
  version: 2,
  sourceUrl: 'https://x.test',
  files: ['https://x.test/a.json', 'https://x.test/b.json'],
  about: ['How.'],
  modes: ['DPS', 'Support'],
  min: 5
}
const scored = (n: number, mode = 'DPS', from = 0): Scored[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `${from + i}`,
    name: `N${from + i}`,
    mode,
    score: -i
  }))
const tiersOf = (list: ReturnType<typeof calculatedList>, mode = 0): string =>
  list.modes[mode].entries.map((e) => e.tier).join(' ')

it('gives each role its own tiers, shares of the ranking', () => {
  const list = calculatedList(
    calculation,
    [...scored(2, 'Support').reverse(), ...scored(20).reverse()],
    'b'
  )
  expect(() => TierListSchema.parse(list)).not.toThrow()
  expect(list.modes.map((m) => m.mode)).toEqual(['DPS', 'Support'])
  expect(tiersOf(list)).toBe('SS SS S S S A A A A B B B B B C C C C D D')
  expect(list.modes[0].entries[0].characterId).toBe('0')
  expect(tiersOf(list, 1)).toBe('SS C')
  expect(list.experimental).toEqual({ about: ['How.'], basis: 'b' })
})
it('refuses too few characters and leaves out a broken number', () => {
  expect(() => calculatedList(calculation, scored(4), '')).toThrow('4 characters calculated')
  const list = calculatedList(
    calculation,
    [...scored(6), { id: 'x', name: 'Broken', mode: 'DPS', score: NaN }],
    ''
  )
  expect(list.modes[0].entries).toHaveLength(6)
  expect(list.experimental!.checks).toEqual(['Left out, the calculation gave no number: Broken.'])
})
it('says what is new, what moved far and what is gone', () => {
  const before = calculatedList(calculation, scored(20), '')
  const now = scored(20).map((s) => (s.id === '19' ? { ...s, score: 1 } : s))
  now[5] = { ...now[5], id: '99', name: 'Newcomer' }
  expect(calculatedList(calculation, now, '', before).experimental!.checks).toEqual([
    'New: Newcomer (DPS, A).',
    'Moved by two tiers or more: N19 (DPS, from D to SS).',
    'No longer calculated: N5 (DPS).'
  ])
  expect(calculatedList(calculation, scored(20), '', before).experimental!.checks).toBeUndefined()
})
it('asks for the files once a day and calculates only when they changed', async () => {
  let text = 'one'
  const read = vi.fn(() => Promise.resolve(new TextEncoder().encode(text)))
  const rank = vi.fn(() => Promise.resolve(scored(10)))
  const first = await readCalculated(calculation, { read, rank, day: '2026-01-01' })
  expect(read.mock.calls.map((c) => c[0 as never])).toEqual(calculation.files)
  expect(await readCalculated(calculation, { read, rank, saved: first, day: '2026-01-01' })).toBe(
    first
  )
  expect(read).toHaveBeenCalledTimes(2)
  const next = await readCalculated(calculation, { read, rank, saved: first, day: '2026-01-02' })
  expect(rank).toHaveBeenCalledTimes(1)
  expect(next.modes).toEqual(first.modes)
  expect(next.experimental!.basis).toContain('2026-01-02')
  text = 'two'
  await readCalculated(calculation, { read, rank, saved: next, day: '2026-01-03' })
  expect(rank).toHaveBeenCalledTimes(2)
  // another version of the calculation
  const old = { ...calculation, version: 1 }
  await readCalculated(old, { read, rank, saved: next, day: '2026-01-02' })
  expect(rank).toHaveBeenCalledTimes(3)
})
it('tells two versions of the files apart', () => {
  const bytes = (s: string): Uint8Array => new TextEncoder().encode(s)
  expect(printOf([bytes('ab')])).not.toBe(printOf([bytes('ba')]))
  expect(printOf([bytes('ab')])).toBe(printOf([bytes('ab')]))
})
it('every calculation has its ranker, its provider and its switch', () => {
  for (const { game, files, modes } of CALCULATIONS) {
    expect(RANKERS[game]).toBeDefined()
    expect(providersFor(game).map((p) => p.id)).toContain(`${game}.tier.calculated`)
    expect(KNOWN_SOURCES[game]!.map((s) => s.id)).toContain(`${game}.tier.calculated`)
    expect(new Set(files).size).toBe(files.length)
    expect(modes.length).toBeGreaterThan(0)
  }
})
it('asks for the files that only the first one names', async () => {
  const read = vi.fn((url: string) => Promise.resolve(new TextEncoder().encode(url)))
  const rank = vi.fn((_game: string, files: Uint8Array[]) => {
    expect(files.map((f) => new TextDecoder().decode(f))).toEqual(['first', 'first-a', 'first-b'])
    return Promise.resolve(scored(10))
  })
  const more = (first: string): string[] => [`${first}-a`, `${first}-b`]
  await readCalculated({ ...calculation, files: ['first'], more }, { read, rank, day: 'x' })
  expect(rank).toHaveBeenCalledTimes(1)
})
