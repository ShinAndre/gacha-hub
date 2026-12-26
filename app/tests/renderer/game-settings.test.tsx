// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { BuildCount, CatalogueGame, GamePreview } from '../../src/shared/added-games'
import type { AddedGameId, SourceState } from '../../src/shared/types'
import type { Settings } from '../../src/main/settings'

const ID: AddedGameId = 'x-test-game'
const settings: Settings = {
  theme: 'jade',
  followGame: false,
  light: false,
  motion: true,
  pageEffect: 'always',
  pageFade: true,
  listMotion: true,
  intro: true,
  introVoice: true,
  uid: {},
  owned: {},
  disabledProviders: [],
  lastGame: 'hsr',
  games: [],
  music: { enabled: false, volume: 50, dir: '', source: {}, customPlaylists: {} }
}
const added = { id: ID, name: 'Test Game', color: '#112233' }
const catalogue: CatalogueGame[] = [
  { id: ID, name: 'Test Game', icon: 'https://www.gacha.gg/img/games/t-icon.webp' },
  { id: 'x-other', name: 'Other', icon: 'https://www.gacha.gg/img/games/o-icon.webp' }
]
const preview: GamePreview = {
  characters: 1234,
  samples: [{ name: 'Aino', icon: 'https://www.gacha.gg/img/a.webp' }],
  tiers: ['gacha.gg'],
  builds: [{ source: 'Game8', characters: 12 }],
  codes: 0,
  guides: []
}
const source = (part: string, over: Partial<SourceState>): SourceState => ({
  providerId: `${ID}.${part}`,
  kind: 'tier',
  label: 'gacha.gg',
  state: 'fresh',
  fetchedAt: '2026-12-23T10:00:00.000Z',
  ...over
})
const gone = { state: 'error', error: 'x', errorCode: 'not-found', fetchedAt: undefined } as const

// The type of the hub is the set of mocks itself.
// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
async function mount(over: Partial<Settings> = {}, sources: SourceState[] = []) {
  vi.resetModules()
  let saved = { ...settings, ...over }
  const nothing = vi.fn(() => () => {})
  const hub = {
    getSettings: vi.fn(async () => saved),
    getWaitingForOldSettings: vi.fn(async () => false),
    setSettings: vi.fn(async (p: Partial<Settings>) => (saved = { ...saved, ...p })),
    getSources: vi.fn(async () => sources.map((state) => ({ state, data: null }))),
    getImageProgress: vi.fn(async () => null),
    getSourcesNotLoaded: vi.fn(async () => false),
    getRefreshing: vi.fn(async () => false),
    onSource: nothing,
    onImages: nothing,
    onSourcesNotLoaded: nothing,
    onRefreshing: nothing,
    onCleared: nothing,
    getCacheDir: vi.fn(async () => 'C:\\x'),
    getMusicDir: vi.fn(async () => 'C:\\m'),
    listTracks: vi.fn(async () => []),
    getCatalogue: vi.fn(async () => catalogue),
    previewGame: vi.fn(async (): Promise<GamePreview | null> => preview),
    countBuilds: vi.fn(async (_: AddedGameId, from: number): Promise<BuildCount | null> => ({
      pages: 12,
      next: Math.min(from + 5, 12),
      found: 3
    })),
    addGame: vi.fn(async () => (saved = { ...saved, games: [added] })),
    removeGame: vi.fn(async () => (saved = { ...saved, games: [], lastGame: 'hsr' }))
  }
  vi.stubGlobal('hub', hub)
  window.hub = hub as unknown as typeof window.hub
  const { default: App } = await import('../../src/renderer/src/App')
  render(<App />)
  await screen.findByRole('navigation', { name: 'Games' })
  return hub
}
const press = (name: string | RegExp): void => {
  fireEvent.click(screen.getByRole('button', { name }))
}
const games = (): (string | null)[] =>
  within(screen.getByRole('navigation', { name: 'Games' }))
    .getAllByRole('button')
    .map((b) => b.textContent)

beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('search, preview, add: the game opens and is in the list', async () => {
  const hub = await mount()
  press('Settings')
  press('Add a game')
  await screen.findByRole('button', { name: 'Other' })
  fireEvent.change(screen.getByRole('searchbox', { name: 'Search a game to add' }), {
    target: { value: 'test' }
  })
  expect(screen.queryByRole('button', { name: 'Other' })).toBeNull()
  press('Test Game')
  const panel = await screen.findByRole('region', { name: 'Test Game' })
  await within(panel).findByText('1,234 characters')
  // twelve pages, read a few at a time: nine have a build
  await within(panel).findByText('Game8 (9 characters)')
  expect(hub.countBuilds.mock.calls.map(([, from]) => from)).toEqual([0, 5, 10])
  expect(within(panel).getByText('None active now')).toBeTruthy()
  // what is missing is said before adding
  expect(within(panel).getByText('Guides').nextSibling?.textContent).toBe('Not found')
  expect(hub.addGame).not.toHaveBeenCalled()
  press('Add Test Game')
  await screen.findByRole('heading', { level: 1, name: 'Test Game' })
  expect(hub.addGame).toHaveBeenCalledWith(ID)
  expect(games()).toHaveLength(11)
  expect(games().at(-1)).toBe('Test Game')
})

it('while the builds are counted, or when they cannot be, the number is a limit', async () => {
  const hub = await mount()
  let fail: (e: Error) => void = () => {}
  hub.countBuilds.mockResolvedValueOnce({ pages: 12, next: 5, found: 3 })
  hub.countBuilds.mockReturnValueOnce(new Promise((_, no) => (fail = no)))
  vi.spyOn(console, 'error').mockImplementation(() => {})
  press('Settings')
  press('Add a game')
  fireEvent.click(await screen.findByRole('button', { name: 'Test Game' }))
  await screen.findByText('Game8 (up to 12 characters, 5 checked)')
  fail(new Error('offline'))
  await screen.findByText('Game8 (up to 12 characters)')
  expect(hub.countBuilds).toHaveBeenCalledTimes(2)
})

it('pages without a single build are no source of builds', async () => {
  const hub = await mount()
  hub.countBuilds.mockResolvedValue({ pages: 12, next: 12, found: 0 })
  press('Settings')
  press('Add a game')
  fireEvent.click(await screen.findByRole('button', { name: 'Test Game' }))
  const label = await screen.findByText('Builds')
  await waitFor(() => expect(label.nextSibling?.textContent).toBe('Not found'))
})

it('a game without characters cannot be added', async () => {
  const hub = await mount()
  hub.previewGame.mockResolvedValue(null)
  press('Settings')
  press('Add a game')
  fireEvent.click(await screen.findByRole('button', { name: 'Test Game' }))
  await screen.findByText(/no characters for this game yet/)
  expect(screen.queryByRole('button', { name: 'Add Test Game' })).toBeNull()
})

it('a catalogue that cannot be read is asked for again', async () => {
  const hub = await mount()
  hub.getCatalogue.mockRejectedValueOnce(new Error('offline'))
  press('Settings')
  press('Add a game')
  fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
  await screen.findByRole('button', { name: 'Test Game' })
})

it('tabs without a source are not shown, and nothing says that something went wrong', async () => {
  await mount({ games: [added], lastGame: ID }, [
    source('characters', { kind: 'characters' }),
    source('tier.gachagg', gone),
    source('tier.game8', gone),
    source('codes.gachagg', { kind: 'codes' }),
    source('codes.game8', { kind: 'codes', label: 'Game8', ...gone }),
    source('farming.game8', { kind: 'farming', ...gone }),
    source('farming.gachagg', { kind: 'farming', ...gone })
  ])
  await screen.findByRole('heading', { level: 1, name: 'Test Game' })
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Tier list' })).toBeNull())
  expect(screen.queryByRole('button', { name: 'Guides' })).toBeNull()
  press('Codes')
  expect(screen.queryByText(/Not found on Game8/)).toBeNull()
  expect(screen.queryByText(/not updated/)).toBeNull()
  // the settings say it all
  press('Settings')
  expect(screen.getByRole('checkbox', { name: 'Enable gacha.gg (tier list)' })).toBeTruthy()
  expect(screen.getByRole('checkbox', { name: 'Enable gacha.gg (codes)' })).toBeTruthy()
  expect(screen.getAllByText(/Not found on/).length).toBeGreaterThan(0)
})

it('is removed after a confirmation, also while it is on screen', async () => {
  const hub = await mount({ games: [added], lastGame: ID })
  expect(games()).toContain('Test Game')
  press('Test Game')
  press('Settings')
  press('Remove Test Game')
  press('Keep it')
  expect(hub.removeGame).not.toHaveBeenCalled()
  press('Remove Test Game')
  press('Remove Test Game')
  await waitFor(() => expect(games()).not.toContain('Test Game'))
  expect(hub.removeGame).toHaveBeenCalledWith(ID)
  await screen.findByRole('heading', { name: 'Sources for Honkai Star Rail' })
})
