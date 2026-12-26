// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Squad, SquadStep, StageDetail, StageIndex } from '../../src/shared/guides'
import type { Card } from '../../src/shared/read-cards'
import type { Character } from '../../src/shared/types'

type Look = import('../../src/renderer/src/read-game').Look
let see: (l: Look) => boolean = () => false
let there: (is: boolean) => void = () => {}
vi.mock('../../src/renderer/src/read-game', async (actual) => ({
  ...(await actual<object>()),
  readGame: (_eyes: unknown, onLook: typeof see, onGame: typeof there) => {
    see = onLook
    there = onGame
    return () => {}
  }
}))
const { Overlay } = await import('../../src/renderer/src/components/Overlay')
const { LiveHelp } = await import('../../src/renderer/src/components/LiveHelp')
const { KILLS, placeIn, POINTS, TITLES } = await import('../../src/renderer/src/read-game')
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
const characters = [
  op('c1', 'Fang', 'Vanguard'),
  op('c2', 'Myrtle', 'Vanguard'),
  op('c3', 'Kroos', 'Sniper'),
  op('c4', 'Ansel', 'Medic')
]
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
  units: {
    芬: { id: 'c1', name: 'Fang' },
    桃金娘: { id: 'c2', name: 'Myrtle' },
    克洛丝: { id: 'c3', name: 'Kroos' },
    安赛尔: { id: 'c4', name: 'Ansel' }
  }
} as unknown as StageIndex
const detail: StageDetail = {
  map: ['Sl', 'hE'],
  limit: 8,
  life: 3,
  dp: 10,
  enemies: [{ id: 'b', level: 0, count: 9 }],
  routes: [
    {
      parts: [
        [
          [0, 0],
          [1, 0],
          [1, 1]
        ]
      ],
      enemies: ['b']
    }
  ],
  arrivals: [{ id: 'b', after: 7 }]
}
const squad: Squad = {
  id: 5,
  author: 'someone',
  likes: 9,
  dislikes: 0,
  uploaded: '',
  challenge: 'no',
  operators: ['芬', '桃金娘', '克洛丝', '安赛尔'].map((name) => ({ name })),
  choices: []
}
const steps: SquadStep[] = [
  { do: 'deploy', name: '芬', at: [1, 0], facing: 'left', dp: 12 },
  { do: 'retreat', name: '芬', kills: 1 }
]
let key: (k: string) => void = () => {}
const overlay = {
  open: vi.fn(async () => {}),
  close: vi.fn(async () => {}),
  onClosed: () => () => {},
  onOpened: () => () => {},
  isOpen: async () => '',
  cards: vi.fn(async () => {}),
  onTaken: () => () => {},
  guide: vi.fn(async () => {}),
  onGuide: () => () => {},
  show: vi.fn(async () => {}),
  faces: async () => [],
  readText: async () => '',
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
    getStageVideos: async () => ({
      data: [{ id: 'v', by: 'KyoStinV', label: 'Easy', several: false }]
    }),
    setSettings
  } as unknown as typeof window.hub
})
afterEach(() => {
  cleanup()
  delete window.overlay
  delete document.documentElement.dataset.overlay
})
const text = (): string => document.querySelector('.overlay')?.textContent ?? ''
const card = (id: string, state: Card['state'] = 'ready'): Card => ({ id, state })
/** Twice: a number read once is not believed, nor is a card missing once. */
const play = async (kills: number, dp: number, ...hand: Card[]): Promise<void> => {
  for (let i = 0; i < 2; i++)
    await act(async () => {
      see({ what: 'match', reading: { kills, total: 9, dp }, row: [...hand].reverse() })
    })
}

it('recognises the stage and the operators, and tells the next step for them', async () => {
  const { container } = render(<Overlay stageId={null} squadId={null} />)
  await act(async () => {})
  // nothing is over the game until there is something to say
  expect(container.textContent).toBe('')
  expect(overlay.show).toHaveBeenLastCalledWith(false)
  await act(async () => void see({ what: 'title', text: 'TR-9\nNothing known' }))
  expect(container.textContent).toBe('')
  let begins = false
  await act(async () => void (begins = see({ what: 'title', text: 'LS-1\nDrill' })))
  expect(begins).toBe(true)
  expect(overlay.show).toHaveBeenLastCalledWith(true)
  expect(text()).toContain('LS-1 Drill')
  expect(text()).toContain('Boss: keep your strongest skills')

  // the key of the video guides is for this stage
  expect(text()).toContain('F10: video guide by KyoStinV')
  act(() => key('guide'))
  expect(overlay.guide).toHaveBeenCalledWith('s1')

  const others = [card('c2', 'dear'), card('c4', 'dear'), card('c3', 'dear')]
  await play(0, 8, card('c1', 'dear'), ...others)
  expect(text()).toContain('0/9 defeated, 8 points')
  expect(text()).toContain('Wait for 12 points')
  expect(text()).toContain('Fang on B1, facing left')
  expect(text()).toContain('Big One, after 7 others')
  await play(0, 12, card('c1'), ...others)
  expect(text()).toContain('Now')
  await play(0, 2, ...others)
  expect(text()).toContain('Wait for 1 defeated')
  expect(setSettings).toHaveBeenCalledWith({ akTeam: ['c3', 'c4', 'c2', 'c1'] })
  await play(1, 9, card('c1', 'cooling'), card('c2'), card('c4'), card('c3'))
  // the squad is done: it goes on with advice of its own
  expect(text()).toContain('Deploy Myrtle')
  act(() => key('back'))
  expect(text()).toContain('Retreat Fang')
  await play(9, 30, card('c3'))
  expect(text()).toContain('All the enemies are defeated')
  act(() => there(false))
  expect(text()).toContain('Arknights is not open')
})

it('without a squad it advises from the map and the operators', async () => {
  window.hub.getSquads = (async () => ({ data: [] })) as unknown as typeof window.hub.getSquads
  render(<Overlay stageId="s1" squadId={null} />)
  await act(async () => {})
  await play(0, 12, card('c1'), card('c3', 'dear'))
  expect(text()).toContain('No full shared squad suits your operators')
  expect(text()).toContain('Deploy Fang on B1')
  expect(text()).toContain('it brings points')
  await play(0, 2, card('c3', 'dear'))
  expect(text()).toContain('Wait for enough points')
  expect(text()).toContain('Deploy Kroos')
})

it('the page of the stage picks the operators and opens the window with the best squad', async () => {
  setSettingsState({ akTeam: ['c2', 'c3', 'c4'], owned: {}, uid: {} } as never)
  // who has everybody comes first
  const own = { ...squad, id: 6, operators: [{ name: '桃金娘' }] }
  render(<LiveHelp stageId="s1" squads={[squad, own]} index={index} characters={characters} />)
  expect(screen.getAllByRole('radio')).toHaveLength(2)
  expect(screen.getByText(/Myrtle\. You have everybody/)).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Add an operator'), { target: { value: 'fan' } })
  await act(async () => fireEvent.click(screen.getByLabelText('Add Fang')))
  expect(setSettings).toHaveBeenCalledWith({ akTeam: ['c2', 'c3', 'c4', 'c1'] })
  await act(async () => fireEvent.click(screen.getByText('Open for this stage')))
  expect(overlay.open).toHaveBeenCalledWith({ stageId: 's1', squadId: 5 })
  expect(screen.getByText('Close it')).toBeTruthy()
})

it('finds the counters in windows of other sizes, with and without a title bar', () => {
  expect(placeIn(KILLS, 'top', 1920, 1080)).toEqual({ x: 816, y: 20, w: 124, h: 42 })
  expect(placeIn(POINTS, 'corner', 1920, 1080)).toEqual({ x: 1808, y: 775, w: 100, h: 63 })
  expect(placeIn(KILLS, 'top', 960, 540 + 32)).toEqual({ x: 408, y: 42, w: 62, h: 21 })
  expect(placeIn(POINTS, 'corner', 960, 540 + 32).y).toBe(387.5 + 32)
  expect(placeIn(TITLES[0].box, 'centre', 960, 540)).toEqual({ x: 240, y: 240, w: 480, h: 145 })
  expect(placeIn(TITLES[1].box, 'side', 960, 540)).toEqual({ x: 620, y: 50, w: 161, h: 56 })
  // wider: the points stay in the corner, the enemies in the middle
  expect(placeIn(POINTS, 'corner', 2560, 1080).x).toBe(2448)
  expect(placeIn(KILLS, 'top', 2560, 1080).x).toBe(1136)
})
