// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { Character } from '../../src/shared/types'
import { CardOverlay } from '../../src/renderer/src/components/CardOverlay'
import { CardsHelp, ShowOverGame } from '../../src/renderer/src/components/CardsHelp'
import { setSettingsState } from '../../src/renderer/src/store'

const who = (id: string, name: string): Character => ({
  id,
  game: 'czn',
  name,
  rarity: 5,
  element: 'Void',
  path: 'Vanguard',
  icon: 'https://x.test/i.png',
  art: 'https://x.test/a.png'
})
const characters = [who('a', 'Alpha'), who('b', 'Beta'), who('c', 'Gamma')]
const state = (kind: string, more = {}): object => ({
  providerId: `czn.${kind}`,
  kind,
  label: 'Game8',
  state: 'fresh',
  ...more
})
const build = {
  characterId: 'a',
  source: 'Game8',
  sourceUrl: 'https://game8.co/a',
  sourceUpdated: '2026-11-13T00:00:00.000Z',
  variants: [
    {
      name: 'Build',
      weapons: [],
      sets: [],
      planars: [],
      mainStats: {},
      subStats: [],
      fields: [
        { label: 'Partner', values: ['Clara'] },
        { label: 'Memory Fragments', values: ['One Set', 'Two Set'] },
        { label: 'Stat priority', values: ['Attack', 'Health'] },
        { label: 'Cards', values: [] }
      ]
    }
  ],
  teams: [{ name: 'Best team', members: ['Alpha', 'Unknown'] }],
  summary: 'A shield for everybody.'
}
const costs = {
  goal: 'level 62',
  parts: [{ name: 'Levels', items: [{ name: 'Unit', count: 2428150 }] }],
  notes: ['Only counted once.'],
  sources: []
}
let team: string[]
let accepted: string[]
let key: (k: string) => void = () => {}
let opened: (game: string) => void = () => {}
const nothing = (): (() => void) => () => {}
const settings = (): object => ({
  overlayTeam: { czn: team },
  overlayAccepted: accepted,
  owned: {},
  uid: {},
  disabledProviders: [],
  games: []
})
const cards = vi.fn(async () => {})
const show = vi.fn(async () => {})
const setSettings = vi.fn(
  async (patch: { overlayTeam: { czn: string[] }; overlayAccepted?: string[] }) => {
    accepted = patch.overlayAccepted ?? accepted
    team = patch.overlayTeam.czn
    return settings()
  }
)
const findGame = vi.fn()
beforeEach(() => {
  vi.clearAllMocks()
  team = ['a', 'gone', 'b']
  accepted = ['czn']
  // jsdom does not open dialogs
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
  window.overlay = {
    cards,
    show,
    findGame,
    close: vi.fn(async () => {}),
    isOpen: async () => '',
    onOpened: (cb: typeof opened) => {
      opened = cb
      return () => {}
    },
    onClosed: nothing,
    onTaken: nothing,
    onKey: (cb: typeof key) => {
      key = cb
      return () => {}
    }
  } as unknown as typeof window.overlay
  window.hub = {
    getSettings: async () => settings(),
    setSettings,
    getSources: async () => [{ state: state('characters'), data: characters }],
    onSource: nothing,
    onCleared: nothing,
    onSourcesNotLoaded: nothing,
    getSourcesNotLoaded: async () => false,
    onRefreshing: nothing,
    getRefreshing: async () => false,
    getWaitingForOldSettings: async () => false,
    getSavedBuild: async () => null,
    getBuild: async (_g: string, id: string) =>
      id === 'a'
        ? { state: state('build'), data: build }
        : { state: state('build', { state: 'error', errorCode: 'not-found' }), data: null },
    getCosts: async () => ({ state: state('costs'), data: costs })
  } as unknown as typeof window.hub
})
afterEach(() => {
  cleanup()
  delete window.overlay
  delete document.documentElement.dataset.overlay
})
const text = (): string => document.querySelector('.overlay')?.textContent ?? ''

it('shows build, team and resources of who was picked, and never looks for the game', async () => {
  render(<CardOverlay game="czn" />)
  await act(async () => {})
  expect(show).toHaveBeenCalledWith(true)
  // the one the app does not know any more is left out
  expect(text()).toContain('AlphaVoid, Vanguard, 1 of 2')
  expect(text()).toContain('PartnerClara')
  expect(text()).toContain('One Set, Two Set')
  expect(text()).toContain('Attack › Health')
  expect(text()).not.toContain('Cards')
  expect(text()).toContain('Alpha, Unknown')
  expect(text()).toContain('Build by Game8, updated on 13/11/2026')
  expect(text()).toContain('From level 1 to: level 62.')
  expect(text()).toContain('2,428,150')
  await act(async () => key('next'))
  expect(text()).toContain('BetaVoid, Vanguard, 2 of 2')
  expect(text()).not.toContain('Clara')
  // round and round, both ways
  await act(async () => key('next'))
  expect(text()).toContain('1 of 2')
  await act(async () => key('back'))
  expect(text()).toContain('2 of 2')
  team = ['c']
  await act(async () => key('team'))
  expect(text()).toContain('GammaVoid, Vanguard')
  expect(text()).not.toContain('F7')
  expect(findGame).not.toHaveBeenCalled()
})

it('turns the pages of what does not fit, and starts again with another character', async () => {
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(624)
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300)
  render(<CardOverlay game="czn" />)
  await act(async () => {})
  expect(text()).toContain('F10: page 1 of 2')
  act(() => key('guide'))
  expect(text()).toContain('F10: page 2 of 2')
  act(() => key('guide'))
  expect(text()).toContain('F10: page 1 of 2')
  act(() => key('guide'))
  await act(async () => key('next'))
  expect(text()).toContain('F10: page 1 of 2')
  vi.restoreAllMocks()
})

it('says what to do when nobody is picked', async () => {
  team = []
  render(<CardOverlay game="czn" />)
  await act(async () => {})
  expect(text()).toContain('Pick who to show here in the Guides of Gacha Hub.')
})

it('the guides pick who is in the window, and an open one follows', async () => {
  setSettingsState(settings() as never)
  render(<CardsHelp game="czn" characters={characters} />)
  await act(async () => {})
  expect(screen.getByText('In the window (2 of 12)')).toBeTruthy()
  expect(screen.getByText(/at your own risk/)).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Add a Combatant'), { target: { value: 'gam' } })
  await act(async () => fireEvent.click(screen.getByLabelText('Add Gamma')))
  expect(setSettings).toHaveBeenLastCalledWith({ overlayTeam: { czn: ['a', 'b', 'c'] } })
  // closed: picking does not open it
  expect(cards).not.toHaveBeenCalled()
  await act(async () => fireEvent.click(screen.getByText('Open the window')))
  expect(cards).toHaveBeenCalledWith('czn')
  act(() => opened('czn'))
  expect(screen.getByText('Close the window')).toBeTruthy()
  await act(async () => fireEvent.click(screen.getByLabelText('Remove Alpha')))
  expect(cards).toHaveBeenCalledTimes(2)
  // the window of another game is not this one
  act(() => opened('ak'))
  expect(screen.getByText('Open the window')).toBeTruthy()
})

it('the page of a character puts it first, within the most that fit, and tells when it fails', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  team = [...'bcdefghijklm']
  setSettingsState(settings() as never)
  render(<ShowOverGame game="czn" character={characters[0]} />)
  await act(async () => fireEvent.click(screen.getByText('Show over the game')))
  expect(setSettings).toHaveBeenLastCalledWith({ overlayTeam: { czn: [...'abcdefghijkl'] } })
  expect(cards).toHaveBeenCalledWith('czn')
  cards.mockRejectedValueOnce(new Error('no'))
  await act(async () => fireEvent.click(screen.getByText('Show over the game')))
  expect(screen.getByRole('alert').textContent).toContain('could not be opened')
  vi.restoreAllMocks()
})

it('warns of the risk before it opens, and nothing happens without a yes', async () => {
  accepted = ['lc']
  setSettingsState(settings() as never)
  render(<ShowOverGame game="czn" character={characters[2]} />)
  const ask = (): Promise<unknown> =>
    act(async () => fireEvent.click(screen.getByText('Show over the game')))
  await ask()
  const box = screen.getByRole('dialog', { name: 'Before you open it over Chaos Zero Nightmare' })
  expect(box.textContent).toContain('at your own risk')
  expect(document.activeElement?.textContent).toBe('Cancel')
  await act(async () => fireEvent.click(screen.getByText('Cancel')))
  expect(screen.queryByRole('dialog')).toBeNull()
  await ask()
  // Esc
  await act(async () => fireEvent(screen.getByRole('dialog'), new Event('cancel')))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(setSettings).not.toHaveBeenCalled()
  expect(cards).not.toHaveBeenCalled()

  await ask()
  await act(async () => fireEvent.click(screen.getByText('I understand, open it')))
  expect(setSettings).toHaveBeenLastCalledWith({ overlayTeam: { czn: ['c', 'a', 'gone', 'b'] } })
  expect(cards).toHaveBeenCalledTimes(1)
  // asked again the next time, until told otherwise
  await ask()
  fireEvent.click(screen.getByRole('checkbox'))
  await act(async () => fireEvent.click(screen.getByText('I understand, open it')))
  expect(accepted).toEqual(['lc', 'czn'])
  await ask()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(cards).toHaveBeenCalledTimes(3)
})
