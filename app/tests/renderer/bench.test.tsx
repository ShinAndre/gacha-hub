// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '../../src/main/settings'
import { BenchView } from '../../src/renderer/src/components/BenchView'
import { setSettingsState } from '../../src/renderer/src/store'
import { BENCH_VERSION, type Bench, type BenchPart } from '../../src/shared/bench'
import type { Character, SourceState } from '../../src/shared/types'

const none: BenchPart = { adds: [], bonuses: [], left: [] }
const base = { hp: 1000, atk: 1000, def: 500 }
const growth = [{ base, step: { hp: 0, atk: 0, def: 0 } }]
const main = (field: string, stat: 'atkP' | 'atk' | 'hp'): Bench['mains']['body'][number] => ({
  field,
  value: 0.4,
  add: { stat, value: 0.4 }
})
const bench: Bench = {
  version: BENCH_VERSION,
  characterId: '1',
  element: 'Ice',
  energy: 120,
  growth,
  spd: 100,
  cr: 0.05,
  cd: 0.5,
  moves: [
    {
      id: 'm',
      name: 'Slash',
      kind: 'skill',
      type: 'Skill',
      icon: '',
      level: 'skill',
      levels: 1,
      hits: [{ values: [1], of: 'atk', to: 'one' }]
    }
  ],
  points: [{ id: 'p', level: 'skill' }],
  talents: [],
  traces: [
    {
      id: 't',
      name: 'Cold',
      icon: '',
      adds: [],
      left: [{ text: 'Something odd by 5% ATK.' }],
      bonuses: [
        { id: 't.0', text: 'DMG +50%, twice.', stat: 'dmg', values: [0.5], most: 2, start: 2 }
      ]
    }
  ],
  eidolons: [],
  cones: [
    { ...none, id: '5', name: 'Cone', icon: 'c', rarity: 5, growth, adds: [[]] },
    {
      ...none,
      id: '6',
      name: 'Sharp cone',
      icon: 'c',
      rarity: 4,
      growth,
      adds: [[{ stat: 'atkP', value: 0.5 }]]
    }
  ],
  sets: [{ id: '7', name: 'Pair', icon: '', planar: false, two: none, four: none }],
  mains: {
    head: [main('HPDelta', 'hp')],
    hands: [main('AttackDelta', 'atk')],
    body: [main('AttackAddedRatio', 'atkP')],
    feet: [main('AttackAddedRatio', 'atkP')],
    sphere: [main('AttackAddedRatio', 'atkP')],
    rope: [main('AttackAddedRatio', 'atkP')]
  },
  subs: [{ field: 'CriticalDamageBase', stat: 'cd', best: 0.06, middle: 0.058 }],
  sources: [{ label: 'StarRailRes', url: 'https://example.com' }]
}
const state: SourceState = {
  providerId: 'hsr.bench.1',
  kind: 'bench',
  label: 'StarRailRes (build test)',
  state: 'fresh'
}
const ann = { id: '1', game: 'hsr', name: 'Ann' } as unknown as Character
const setSettings = vi.fn(async (patch: object) => ({ ...DEFAULT_SETTINGS, ...patch }))
const getBench = vi.fn(async (): Promise<unknown> => ({ state, data: bench }))
beforeEach(() => {
  vi.useFakeTimers()
  setSettings.mockClear()
  getBench.mockClear()
  Object.assign(window, { hub: { getBench, setSettings, openExternal: vi.fn() } })
  setSettingsState(DEFAULT_SETTINGS)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})
const open = async (): Promise<() => void> => {
  const { unmount } = render(<BenchView game="hsr" character={ann} build={null} />)
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Test a build' }))
  })
  return unmount
}
const damage = (): number =>
  Number(document.querySelector('.bench-top output')!.textContent!.replace(/,/g, ''))

it('reads its data only once it is opened, and shows the damage of the build', async () => {
  render(<BenchView game="hsr" character={ann} build={null} />)
  expect(getBench).not.toHaveBeenCalled()
  cleanup()
  await open()
  expect(getBench).toHaveBeenCalledWith('hsr', '1')
  expect(damage()).toBeGreaterThan(0)
  expect(screen.getByText('Same as build B')).toBeTruthy()
  // read and not counted: said, not hidden
  expect(screen.getByText('Something odd by 5% ATK.', { exact: false })).toBeTruthy()
})
it('compares the build that changes with the other, and saves both once', async () => {
  await open()
  const before = damage()
  fireEvent.change(screen.getByLabelText('Light Cone'), { target: { value: '6' } })
  expect(damage()).toBeGreaterThan(before)
  expect(screen.getByText(/^\+.*% against build B$/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'One roll more of CRIT DMG' }))
  expect(setSettings).not.toHaveBeenCalled()
  await act(async () => vi.advanceTimersByTime(1000))
  expect(setSettings).toHaveBeenCalledTimes(1)
  expect(setSettings.mock.calls[0][0]).toMatchObject({
    bench: { 'hsr:1': { a: { cone: '6', rank: 5 }, b: { cone: '5' } } }
  })
  fireEvent.click(screen.getByRole('button', { name: 'Build B' }))
  expect(damage()).toBe(before)
  fireEvent.click(screen.getByRole('button', { name: 'Copy B to A' }))
  expect(screen.getByText('Same as build A')).toBeTruthy()
})
it('switches a bonus off, or counts it fewer times', async () => {
  await open()
  const full = damage()
  const bonus = screen.getByText('DMG +50%, twice.', { exact: false }).closest('li')!
  fireEvent.click(within(bonus).getByRole('button', { name: 'Once less' }))
  expect(damage() / full).toBeCloseTo(1.5 / 2, 2)
  fireEvent.click(within(bonus).getByRole('checkbox'))
  expect(damage() / full).toBeCloseTo(1 / 2, 2)
})
it('saves the last change also when the page is left at once', async () => {
  const leave = await open()
  fireEvent.click(screen.getByRole('button', { name: 'One roll more of CRIT DMG' }))
  leave()
  expect(setSettings).toHaveBeenCalledTimes(1)
})
it('says when the data could not be read', async () => {
  getBench.mockResolvedValueOnce({ state: { ...state, state: 'error' }, data: null })
  await open()
  expect(screen.getByRole('status').textContent).toContain('could not be read')
})
it('asks for the points of the Path of Elation, and only there', async () => {
  const unmount = await open()
  expect(screen.queryByLabelText(/Punchline/)).toBeNull()
  unmount()
  const joy: Bench = {
    ...bench,
    elation: { punchline: 30, banger: 60 },
    moves: [
      {
        ...bench.moves[0],
        hits: [{ values: [1], of: 'elation', kind: 'elation', to: 'one' }]
      }
    ]
  }
  getBench.mockResolvedValueOnce({ state, data: joy })
  await open()
  const before = damage()
  expect(screen.getByLabelText(/Punchline/)).toBeTruthy()
  fireEvent.change(screen.getByLabelText(/Certified Banger/), { target: { value: '240' } })
  expect(damage() / before).toBeCloseTo(3.5 / 2, 2)
})
