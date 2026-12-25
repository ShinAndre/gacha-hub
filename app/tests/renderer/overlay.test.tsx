// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Squad, SquadStep, StageDetail, StageIndex } from '../../src/shared/guides'
import type { Reading } from '../../src/shared/live-help'
import type { Character } from '../../src/shared/types'

let read: (r: Reading) => void = () => {}
let there: (is: boolean) => void = () => {}
vi.mock('../../src/renderer/src/read-game', async (actual) => ({
  ...(await actual<object>()),
  readGame: (_find: unknown, onReading: typeof read, onGame: typeof there) => {
    read = onReading
    there = onGame
    return () => {}
  }
}))
const { Overlay } = await import('../../src/renderer/src/components/Overlay')
const { LiveHelp } = await import('../../src/renderer/src/components/LiveHelp')
const { KILLS, placeIn, POINTS } = await import('../../src/renderer/src/read-game')
const { setSettingsState } = await import('../../src/renderer/src/store')

const op = (id: string, name: string, path: string): Character => ({
  id,
  game: 'ak',
  name,
  path,
  rarity: 5,
  icon: `https://x.test/${id}.png`,
  art: ''
})
const characters = [op('c1', 'Fang', 'Vanguard'), op('c2', 'Myrtle', 'Vanguard')]
const index = {
  groups: [
    {
      id: 'g',
      name: '',
      label: '',
      kind: 'supplies',
      stages: [{ id: 's1', code: 'LS-1', name: 'Drill' }]
    }
  ],
  items: {},
  enemies: {
    b: { name: 'Big One', kind: 'boss', notes: [], levels: [{ hp: 1, atk: 1, def: 1, res: 0 }] }
  },
  units: { 芬: { id: 'c1', name: 'Fang' }, 桃金娘: { id: 'c2', name: 'Myrtle' } }
} as unknown as StageIndex
const detail: StageDetail = {
  map: ['Sl', 'hE'],
  limit: 8,
  life: 3,
  dp: 10,
  enemies: [{ id: 'b', level: 0, count: 1 }],
  routes: [],
  arrivals: [{ id: 'b', after: 7 }]
}
const squad: Squad = {
  id: 5,
  author: 'someone',
  likes: 9,
  dislikes: 0,
  uploaded: '',
  challenge: 'no',
  operators: [{ name: '芬' }],
  choices: []
}
const steps: SquadStep[] = [
  { do: 'deploy', name: '芬', at: [1, 0], facing: 'left', dp: 12 },
  { do: 'retreat', name: '芬', kills: 4 }
]
let key: (k: string) => void = () => {}
const overlay = {
  open: vi.fn(async () => {}),
  close: vi.fn(async () => {}),
  onClosed: () => () => {},
  findGame: async () => [],
  onKey: (cb: typeof key) => {
    key = cb
    return () => {}
  }
}
const setSettings = vi.fn(async (patch: object) => ({ akTeam: [], ...patch }))
beforeEach(() => {
  window.overlay = overlay
  window.hub = {
    getSources: async () => [
      { state: { providerId: 'ak.stages' }, data: index },
      { state: { providerId: 'ak.characters' }, data: characters }
    ],
    getSettings: async () => ({ akTeam: ['c2'] }),
    getStage: async () => ({ data: detail }),
    getSquads: async () => ({ data: [squad] }),
    getSquadSteps: async () => ({ data: steps }),
    setSettings
  } as unknown as typeof window.hub
})
afterEach(() => {
  cleanup()
  delete window.overlay
  delete document.documentElement.dataset.overlay
})
const text = (): string => document.querySelector('.overlay')?.textContent ?? ''

it('tells the next step for the operators in use, and moves on with the game', async () => {
  render(<Overlay stageId="s1" squadId={5} />)
  await screen.findByText(/LS-1/)
  act(() => there(true))
  expect(text()).toContain('Waiting for the stage to start')
  act(() => read({ kills: 0, total: 9, dp: 8 }))
  expect(text()).toContain('0/9 defeated, 8 points')
  expect(text()).toContain('Wait for 12 points')
  expect(text()).toContain('Myrtle (instead of Fang) on B1, facing left')
  expect(text()).toContain('Big One, after 7 others')
  act(() => read({ kills: 1, total: 9, dp: 12 }))
  expect(text()).toContain('Now')
  act(() => read({ kills: 2, total: 9, dp: 2 }))
  expect(text()).toContain('Wait for 4 defeated')
  act(() => key('back'))
  expect(text()).toContain('Deploy')
  act(() => key('next'))
  act(() => key('next'))
  expect(text()).toContain('All the steps are done')
  act(() => there(false))
  expect(text()).toContain('Arknights is not open')
})

it('without a squad it gives the general advice', async () => {
  render(<Overlay stageId="s1" squadId={null} />)
  await screen.findByText(/No shared squad suits your operators/)
  expect(text()).toContain('Boss: keep your strongest skills')
})

it('the page of the stage picks the operators and opens the window with the best squad', async () => {
  setSettingsState({ akTeam: ['c2'], owned: {}, uid: {} } as never)
  // one operator replaced out of one: nothing is left of that squad
  const own = { ...squad, id: 6, operators: [{ name: '桃金娘' }] }
  render(<LiveHelp stageId="s1" squads={[squad, own]} index={index} characters={characters} />)
  expect(screen.getAllByRole('radio')).toHaveLength(1)
  expect(screen.getByText(/Myrtle\. You have everybody/)).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Add an operator'), { target: { value: 'fan' } })
  await act(async () => fireEvent.click(screen.getByLabelText('Add Fang')))
  expect(setSettings).toHaveBeenCalledWith({ akTeam: ['c2', 'c1'] })
  await act(async () => fireEvent.click(screen.getByText('Open over the game')))
  expect(overlay.open).toHaveBeenCalledWith({ stageId: 's1', squadId: 5 })
  expect(screen.getByText('Close it')).toBeTruthy()
})

it('finds the counters in windows of other sizes, with and without a title bar', () => {
  expect(placeIn(KILLS, 'top', 1920, 1080)).toEqual({ x: 816, y: 20, w: 124, h: 42 })
  expect(placeIn(POINTS, 'corner', 1920, 1080)).toEqual({ x: 1808, y: 775, w: 100, h: 63 })
  expect(placeIn(KILLS, 'top', 960, 540 + 32)).toEqual({ x: 408, y: 42, w: 62, h: 21 })
  expect(placeIn(POINTS, 'corner', 960, 540 + 32).y).toBe(387.5 + 32)
  // wider: the points stay in the corner, the enemies in the middle
  expect(placeIn(POINTS, 'corner', 2560, 1080).x).toBe(2448)
  expect(placeIn(KILLS, 'top', 2560, 1080).x).toBe(1136)
})
