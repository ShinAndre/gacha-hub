// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '../../src/main/settings'
import { BenchView } from '../../src/renderer/src/components/BenchView'
import { gives, traitName } from '../../src/renderer/src/components/fgoNames'
import { setSettingsState } from '../../src/renderer/src/store'
import { FGO_BENCH_VERSION, type FgoBench, type FgoSource } from '../../src/shared/fgo-bench'
import type { Character } from '../../src/shared/types'

const source = (id: string, name: string, over: Partial<FgoSource> = {}): FgoSource => ({
  id,
  name,
  text: `${name} does it.`,
  effects: [],
  left: [],
  ...over
})
const each = <T,>(v: T): { buster: T; arts: T; quick: T; extra: T } => ({
  buster: v,
  arts: v,
  quick: v,
  extra: v
})
const cards = { atk: [1.5, 1.8, 2.1], np: [1, 1.5, 2] }
const bench: FgoBench = {
  version: FGO_BENCH_VERSION,
  characterId: '2',
  className: 'saber',
  attribute: 'earth',
  rarity: 5,
  lvMax: 2,
  atk: [100, 1000],
  hp: [100, 1000],
  deck: ['buster', 'buster', 'arts', 'arts', 'quick'],
  hits: each([100]),
  gain: each([50]),
  classRate: 1,
  classes: { lancer: 2 },
  attributes: { earth: 1 },
  rules: {
    cards: each(cards),
    firstBuster: 0.5,
    firstArts: 1,
    rate: 0.23,
    crit: 2,
    critNp: 2,
    busterChain: 0.2,
    artsChain: 0.2,
    extraSame: 3.5,
    extra: 2,
    low: 0.9,
    high: 1.1
  },
  skills: [
    [
      {
        ...source('1', 'Charge', {
          effects: [
            { id: '1.0', stat: 'atk', values: [[0.5]], pick: 0 },
            { id: '1.1', stat: 'atk', values: [[0.1]], pick: 1 },
            { id: '1.2', stat: 'power', values: [[1]], vs: { traits: ['dragon'] } },
            { id: '1.3', stat: 'np', values: [[1]], when: 'on a field with Shore' }
          ],
          left: ['ATK Up: Increase ATK each turn']
        }),
        slot: 1
      }
    ]
  ],
  passives: [],
  appends: [],
  nps: [
    {
      ...source('8', 'Blast'),
      card: 'buster',
      version: 1,
      gain: [50],
      hits: [100],
      damage: { all: true, values: [[3]] }
    }
  ],
  ces: [
    {
      id: '5',
      name: 'Grail',
      icon: 'https://x.test/g.png',
      rarity: 5,
      levels: 100,
      atk: 0,
      hp: 0,
      normal: source('5', 'Grail', { effects: [{ id: '5.0', stat: 'np', values: [[0.6]] }] }),
      max: source('5', 'Grail', { effects: [{ id: '5.0', stat: 'np', values: [[0.8]] }] })
    }
  ],
  growths: [[0]],
  sources: [{ label: 'Atlas Academy', url: 'https://example.com' }]
}
const setSettings = vi.fn(async (patch: object) => ({ ...DEFAULT_SETTINGS, ...patch }))
beforeEach(() => {
  vi.useFakeTimers()
  setSettings.mockClear()
  const state = { providerId: 'fgo.bench.2', kind: 'bench', label: 'Atlas Academy', state: 'fresh' }
  Object.assign(window, {
    hub: { getBench: async () => ({ state, data: bench }), setSettings, openExternal: vi.fn() }
  })
  setSettingsState(DEFAULT_SETTINGS)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})
const damage = (): number =>
  Number(document.querySelector('.bench-top output')!.textContent!.replace(/,/g, ''))
const pick = (name: string, value: string): void => {
  fireEvent.change(screen.getByRole('combobox', { name }), { target: { value } })
}
const open = async (): Promise<void> => {
  const ann = { id: '2', game: 'fgo', name: 'Ann' } as unknown as Character
  render(<BenchView game="fgo" character={ann} build={null} />)
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Test a build' }))
  })
}

it('tests a turn of a Servant and saves the builds apart from those of Star Rail', async () => {
  await open()
  const before = damage()
  expect(before).toBeGreaterThan(0)
  pick('Craft Essence', '5')
  const withCe = damage()
  expect(withCe).toBeGreaterThan(before)
  fireEvent.click(screen.getByRole('checkbox', { name: /limit broken/ }))
  expect(damage()).toBeGreaterThan(withCe)
  expect(screen.getByText(/against build B$/)).toBeTruthy()
  await act(async () => vi.advanceTimersByTime(1000))
  expect(setSettings).toHaveBeenCalledTimes(1)
  expect(setSettings.mock.calls[0][0]).toMatchObject({
    fgoBench: { 'fgo:2': { a: { ce: '5', ceMax: true }, b: { ce: '' } } }
  })
})
it('counts the option chosen, the traits ticked and the conditions switched on', async () => {
  await open()
  const first = damage()
  pick('Effect chosen', '1')
  expect(damage()).toBeLessThan(first)
  pick('Effect chosen', '0')
  fireEvent.click(screen.getByRole('checkbox', { name: 'Dragon' }))
  const dragon = damage()
  expect(dragon).toBeGreaterThan(first)
  const field = screen.getByRole<HTMLInputElement>('checkbox', { name: /Only on a field/ })
  expect(field.checked).toBe(false)
  fireEvent.click(field)
  expect(damage()).toBeGreaterThan(dragon)
  expect(screen.getByText(/each turn/)).toBeTruthy()
})
it('changes the cards of the turn, with the Noble Phantasm once at most', async () => {
  await open()
  expect(screen.getByRole('rowheader', { name: /^Noble Phantasm \(Buster\)/ })).toBeTruthy()
  const second = screen.getByRole('combobox', { name: 'Second card' })
  expect(second.querySelector('[value=np]')).toBeNull()
  pick('First card', 'other')
  expect(screen.queryByRole('rowheader', { name: /Extra Attack/ })).toBeNull()
  expect(second.querySelector('[value=np]')).toBeTruthy()
})
it('writes effects and traits in plain words', () => {
  expect(traitName('alterEgo')).toBe('Alter Ego')
  expect(traitName('buffBurn')).toBe('Burn state')
  expect(traitName('lowRarity')).toBe('1★ or 2★')
  const e = { id: 'x', values: [[0]] }
  expect(gives({ ...e, stat: 'card', cards: ['arts'] }, 0.35)).toBe('Arts +35%')
  expect(gives({ ...e, stat: 'def' }, 0.2)).toBe('Enemy DEF −20%')
  expect(gives({ ...e, stat: 'flat' }, 175)).toBe('Damage +175')
  expect(gives({ ...e, stat: 'power', vs: { traits: ['dragon', 'fae'] } }, 0.125)).toBe(
    'Damage +12.5% against Dragon or Fae'
  )
})
