// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  GuidesView,
  newGuidePlace,
  type GuidePlace
} from '../../src/renderer/src/components/GuidesView'
import { signFor } from '../../src/renderer/src/components/GuideIcon'
import type { GuideData } from '../../src/renderer/src/hooks'
import type { Squad, SquadStep, Stage, StageDetail, StageIndex } from '../../src/shared/guides'
import type { Character, GameId, SourceState } from '../../src/shared/types'

const stage = (id: string, code: string, name: string, over: Partial<Stage> = {}): Stage => ({
  id,
  code,
  name,
  sanity: 18,
  exp: 0,
  lmd: 0,
  description: 'Hold the line',
  path: id,
  drops: [],
  ...over
})
const now = Date.now()
const days = (n: number): string => new Date(now + n * 86_400_000).toISOString()
const event = (id: string, name: string, from: number, to: number): StageIndex['groups'][0] => ({
  id,
  name,
  label: 'Side Story',
  kind: 'event',
  runs: [{ start: days(from), end: days(to) }],
  stages: [stage(`${id}_1`, `${id}-1`, name)]
})
const index: StageIndex = {
  groups: [
    {
      id: 'main_1',
      name: 'Evil Time',
      label: 'Episode 1',
      kind: 'campaign',
      stages: [
        stage('easy_1', '1-1', 'Start', { mode: 'Story' }),
        stage('main_1', '1-1', 'Start', {
          mode: 'Standard',
          drops: [{ id: 'gold', kind: 'regular', rate: 'often' }]
        }),
        stage('main_2', '1-2', 'Bridge', { mode: 'Standard' })
      ]
    },
    event('A', 'Now On', -1, 1),
    event('B', 'Soon', 2, 3),
    event('C', 'Gone', -9, -8)
  ],
  items: { gold: { name: 'Pure Gold', icon: 'https://x.test/g.png' } },
  enemies: {
    e1: {
      name: 'Tank',
      kind: 'elite',
      notes: ['Hits hard'],
      levels: [{ hp: 9000, atk: 500, def: 1200, res: 0 }]
    }
  },
  units: { 山: { id: 'char_1', name: 'Mountain' } }
}
const detail: StageDetail = {
  map: ['Sl', 'hE'],
  limit: 8,
  life: 3,
  dp: 10,
  enemies: [{ id: 'e1', level: 0, count: 4 }],
  routes: [
    {
      parts: [
        [
          [0, 0],
          [1, 1]
        ]
      ],
      enemies: ['e1']
    }
  ]
}
const squad: Squad = {
  id: 7,
  author: 'someone',
  likes: 90,
  dislikes: 1,
  uploaded: days(-20),
  challenge: 'no',
  operators: [{ name: '山', skill: 2 }],
  choices: []
}
const steps: SquadStep[] = [
  { do: 'deploy', name: '山', at: [1, 0], facing: 'left' },
  { do: 'retreat', name: '山' }
]
const mountain: Character = {
  id: 'char_1',
  game: 'ak',
  name: 'Mountain',
  rarity: 6,
  icon: 'https://x.test/m.png',
  art: ''
}
const state: SourceState = { providerId: 'x', kind: 'stages', label: 'X', state: 'fresh' }
const hub = {
  getStage: vi.fn(async (): Promise<unknown> => ({ state, data: detail })),
  getSquads: vi.fn(async (): Promise<unknown> => ({ state, data: [squad] })),
  getStageVideos: async () => ({
    state: { providerId: 'ak.videos', kind: 'videos', label: 'YouTube', state: 'fresh' },
    data: []
  }),
  getSquadSteps: vi.fn(async (): Promise<unknown> => ({ state, data: steps })),
  openExternal: vi.fn(async () => {})
}
beforeEach(() => {
  window.hub = hub as unknown as typeof window.hub
  vi.clearAllMocks()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const none: GuideData = { farming: null, materials: null, stages: null }
function show(guides: Partial<GuideData>, game: GameId = 'ak'): { place: () => GuidePlace } {
  let place = newGuidePlace()
  render(
    <main>
      <GuidesView
        game={game}
        guides={{ ...none, ...guides }}
        sources={[]}
        characters={[mountain]}
        owned={new Set(['char_1'])}
        place={() => place}
        onKeep={(changed) => (place = { ...place, ...changed })}
      />
    </main>
  )
  return { place: () => place }
}
const press = (name: string | RegExp): void =>
  void fireEvent.click(screen.getByRole('button', { name }))
const openEpisode = (): void => {
  const details = screen.getByText('Evil Time').closest('details') as HTMLDetailsElement
  details.open = true
  fireEvent(details, new Event('toggle'))
}

describe('Arknights stages', () => {
  it('shows one button per code, which opens on the Standard version', async () => {
    show({ stages: index })
    openEpisode()
    expect(screen.getAllByRole('button', { name: /^1-1/ })).toHaveLength(1)
    press(/^1-1/)
    expect(await screen.findByText('Tank')).toBeTruthy()
    expect(hub.getStage).toHaveBeenCalledWith('main_1')
    expect(screen.getByText('High DEF, use Arts damage: Tank.')).toBeTruthy()
    expect(screen.getByText('Pure Gold')).toBeTruthy()
    press('Story')
    expect(hub.getStage).toHaveBeenLastCalledWith('easy_1')
    await screen.findByText('Tank')
  })
  it('Back returns to the list as it was, with the focus on the stage', async () => {
    const { place } = show({ stages: index })
    openEpisode()
    press(/^1-2/)
    await screen.findByText('Tank')
    expect(place().stage).toBe('main_2')
    press('Back')
    expect(document.activeElement?.textContent).toContain('1-2')
  })
  it('sorts the events by when they run, and finds them by name', () => {
    show({ stages: index })
    press('Events')
    const parts = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(parts).toEqual(['Running now', 'Coming next', 'Closed'])
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'gone' } })
    expect(screen.getByRole('button', { name: /C-1/ })).toBeTruthy()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzz' } })
    expect(screen.getByRole('status').textContent).toBe('No stage matches “zzz”.')
  })
  it('names the operators of a squad in English and says which are owned', async () => {
    show({ stages: index })
    openEpisode()
    press(/^1-1/)
    expect(await screen.findByText('Mountain')).toBeTruthy()
    expect(screen.getByText('Owned')).toBeTruthy()
    expect(document.body.textContent).not.toContain('山')
  })
  it('without an answer the page says it and keeps the rest', async () => {
    hub.getStage.mockResolvedValueOnce({
      state: { ...state, state: 'error', errorCode: 'unreachable' },
      data: null
    })
    hub.getSquads.mockResolvedValueOnce({ state, data: [] })
    show({ stages: index })
    openEpisode()
    press(/^1-1/)
    expect(await screen.findByText('The map of this stage is not available.')).toBeTruthy()
    expect(screen.getByText(/No squad has been shared/)).toBeTruthy()
    press('Search other videos')
    expect(hub.openExternal).toHaveBeenCalledWith(
      'https://www.youtube.com/results?search_query=Arknights%201-1%20Start%20guide'
    )
  })
})

describe('the moving map', () => {
  it('shows the enemies on their way and stops them on request', async () => {
    show({ stages: index })
    openEpisode()
    press(/^1-1/)
    await screen.findByText('Tank')
    expect(document.querySelectorAll('animateMotion')).toHaveLength(1)
    press('Stop the enemies')
    expect(screen.getByRole('button', { name: 'Move the enemies' })).toBeTruthy()
    press('Tank')
    expect(screen.getByRole('button', { name: 'Tank' }).getAttribute('aria-pressed')).toBe('true')
  })
  it('plays the steps of a squad one after the other and ends by itself', async () => {
    show({ stages: index })
    openEpisode()
    press(/^1-1/)
    fireEvent.click(await screen.findByRole('button', { name: 'Show the steps' }))
    const list = (await screen.findByText(/facing left/)).closest('ol') as HTMLElement
    const current = (): string | null | undefined =>
      within(list)
        .getAllByRole('listitem')
        .find((li) => li.getAttribute('aria-current') === 'step')?.textContent
    const standing = (): number => document.querySelectorAll('.map-unit').length
    // all the steps done: the operator has left
    expect([current(), standing()]).toEqual(['Retreat Mountain', 0])
    vi.useFakeTimers()
    press('Play the steps')
    expect([current(), standing()]).toEqual(['Deploy Mountain on B1, facing left', 1])
    act(() => void vi.advanceTimersByTime(1500))
    expect([current(), standing()]).toEqual(['Retreat Mountain', 0])
    act(() => void vi.advanceTimersByTime(1500))
    expect(screen.getByRole('button', { name: 'Play the steps' })).toBeTruthy()
    press('Previous step')
    expect(standing()).toBe(1)
  })
})

describe('farming', () => {
  const page = (title: string, over: object = {}): object => ({
    title,
    topic: 'premium',
    url: 'https://x.test/a',
    sections: [{ title: 'Daily missions', level: 2, text: 'Do them.' }],
    ...over
  })
  const farming = {
    source: 'Game8',
    pages: [
      page('Gems', { sourceUpdated: '2024-01-01T00:00:00.000Z', picture: 'https://x.test/p.png' }),
      page('Gone', { sections: [] }),
      page('Tasks', { topic: 'routine' })
    ]
  } as GuideData['farming']

  it('shows the pages of a topic, how old they are, and the link of one that is gone', () => {
    show({ farming }, 'hsr')
    expect(screen.queryByRole('button', { name: 'Campaign' })).toBeNull()
    expect(screen.getByText('Possibly outdated')).toBeTruthy()
    expect(screen.getByText('This page could not be read. Open it on Game8.')).toBeTruthy()
    expect(screen.queryByText('Tasks')).toBeNull()
    press('Daily and weekly')
    expect(screen.getByText('Tasks')).toBeTruthy()
  })
  it('a picture that is missing gives way to a sign', () => {
    show({ farming }, 'hsr')
    const picture = document.querySelector('.guide-picture img') as HTMLImageElement
    fireEvent.error(picture)
    expect(document.querySelector('.guide-picture img')).toBeNull()
    expect(document.querySelector('.guide-picture svg')).toBeTruthy()
  })
  it('opens the stage that gives a material from the list', async () => {
    const materials = {
      source: 'Penguin Statistics',
      items: [
        {
          id: 'gold',
          name: 'Gold',
          tier: 4,
          stages: [{ stageId: 'main_2', code: '1-2', sanity: 18, rate: 0.5, runs: 2000 }]
        }
      ]
    }
    show({ stages: index, materials })
    press('Farming')
    press('Resources')
    press('1-2: 36.0 sanity each, 2,000 runs reported')
    await screen.findByText('Tank')
    expect(hub.getStage).toHaveBeenCalledWith('main_2')
  })
})

it('signs say what a heading is about', () => {
  expect(signFor('Daily missions')).toBe('calendar')
  expect(signFor('Open treasure chests')).toBe('chest')
  expect(signFor('Zzz')).toBe('book')
})
