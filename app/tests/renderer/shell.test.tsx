// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StrictMode } from 'react'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { Character, GameId, SourceState, TierList } from '../../src/shared/types'
import type { Settings, SettingsPatch } from '../../src/main/settings'
import { DISK_STUCK } from '../../src/shared/disk'
import { CharacterListSchema, TierListSchema } from '../../src/shared/schemas'

const baseSettings: Settings = {
  theme: 'cinematico',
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
const ch = (id: string, name: string): Character => ({
  id,
  game: 'hsr',
  name,
  rarity: 5,
  icon: 'https://x.test/i.png',
  art: 'https://x.test/a.png'
})
const chars = [ch('1', 'Alpha'), ch('2', 'Beta')]
const src = (over: Partial<SourceState>): SourceState => ({
  providerId: 'hsr.characters',
  kind: 'characters',
  label: 'StarRailRes',
  state: 'fresh',
  fetchedAt: '2026-12-10T10:30:00.000Z',
  ...over
})

interface Opts {
  strict?: boolean
  linkAccount?: () => Promise<unknown>
  settings?: Partial<Settings>
  snapshot?: { state: SourceState; data: unknown }[]
  progress?: { done: number; total: number } | null
  /** games shown as if they had no sources yet */
  soon?: GameId[]
}

// The type of the hub is the set of mocks itself.
// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
async function mount(o: Opts = {}) {
  vi.resetModules()
  const { GAMES } = await import('../../src/shared/games')
  for (const g of GAMES) if (o.soon?.includes(g.id)) g.implemented = false
  const settings = { ...baseSettings, ...o.settings }
  const hub = {
    getSettings: vi.fn(async () => settings),
    getSettingsFile: vi.fn(async () => 'C:\\x\\settings.json'),
    setSettings: vi.fn(async (p: SettingsPatch) => ({
      ...settings,
      ...p,
      music: { ...settings.music, ...p.music }
    })),
    setSource: vi.fn(async (id: string, on: boolean) => ({
      ...settings,
      disabledProviders: on ? [] : [id]
    })),
    setOwned: vi.fn(async (g: string, id: string, owned: boolean) => ({
      ...settings,
      owned: { [g]: owned ? [id] : [] }
    })),
    refreshAll: vi.fn(async () => {}),
    getSources: vi.fn(async () => o.snapshot ?? [{ state: src({}), data: chars }]),
    onSource: vi.fn<(cb: (s: SourceState, data: unknown) => void) => () => void>(() => () => {}),
    getImageProgress: vi.fn(async () => o.progress ?? null),
    onImages: vi.fn(() => () => {}),
    getSourcesNotLoaded: vi.fn(async () => false),
    onSourcesNotLoaded: vi.fn<(cb: (notLoaded: boolean) => void) => () => void>(() => () => {}),
    getRefreshing: vi.fn(async () => false),
    onRefreshing: vi.fn<(cb: (refreshing: boolean) => void) => () => void>(() => () => {}),
    onCleared: vi.fn<(cb: () => void) => () => void>(() => () => {}),
    getWaitingForOldSettings: vi.fn(async () => false),
    getCacheDir: vi.fn(async () => 'C:\\data\\gacha-hub'),
    openCacheDir: vi.fn(async () => {}),
    getSavedBuild: vi.fn(async (): Promise<unknown> => null),
    getBuild: vi.fn(async () => ({ state: src({ kind: 'build' }), data: null })),
    getCosts: vi.fn(async (): Promise<unknown> => ({ state: src({ kind: 'costs' }), data: null })),
    getStage: vi.fn(async () => ({ state: src({ kind: 'stages' }), data: null })),
    getSquads: vi.fn(async () => ({ state: src({ kind: 'squads' }), data: null })),
    getSquadSteps: vi.fn(async () => ({ state: src({ kind: 'squads' }), data: null })),
    getStageVideos: vi.fn(async () => ({ state: src({ kind: 'videos' }), data: null })),
    getVideoStart: vi.fn(async () => null),
    linkAccount: vi.fn(
      o.linkAccount ??
        (async () => ({
          state: src({ providerId: 'hsr.account', kind: 'account', label: 'Mihomo' }),
          data: null
        }))
    ),
    openExternal: vi.fn(async () => {}),
    clearCache: vi.fn(async () => {}),
    listTracks: vi.fn(async () => []),
    getMusicDir: vi.fn(async () => 'C:\\Music\\GachaHub'),
    chooseMusicDir: vi.fn(async () => ({
      ...settings,
      music: { ...settings.music, dir: 'D:\\OST' }
    })),
    openMusicDir: vi.fn(async () => {}),
    checkVideo: vi.fn(async () => ({ facts: null }))
  }
  vi.stubGlobal('hub', hub)
  window.hub = hub as unknown as typeof window.hub
  const { default: App } = await import('../../src/renderer/src/App')
  render(
    o.strict ? (
      <StrictMode>
        <App />
      </StrictMode>
    ) : (
      <App />
    )
  )
  await screen.findByRole('navigation', { name: 'Games' })
  return hub
}

const tierList = (source: string, names: string[]): TierList => ({
  source,
  sourceUrl: 'https://x.test',
  modes: [
    {
      mode: 'Overall',
      tiers: ['S'],
      entries: names.map((sourceName) => ({ characterId: null, sourceName, tier: 'S' }))
    }
  ]
})

beforeEach(() => {
  document.documentElement.removeAttribute('data-theme')
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('settings that cannot be read', () => {
  it('names the file and what to do, saves nothing, and opens as soon as it can', async () => {
    const hub = await mount()
    const { act } = await import('@testing-library/react')
    cleanup()
    vi.resetModules()
    vi.useFakeTimers()
    hub.getSettings.mockRejectedValue(new Error('EISDIR'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { default: App } = await import('../../src/renderer/src/App')
    render(<App />)
    await act(() => vi.advanceTimersByTimeAsync(100))
    expect(screen.queryByRole('alert')).toBeNull()
    await act(() => vi.advanceTimersByTimeAsync(10_000))
    const text = screen.getByRole('alert').textContent
    expect(text).toContain('C:\\x\\settings.json')
    expect(text).toMatch(/close.*permission.*folder/i)
    expect(screen.queryByRole('navigation')).toBeNull()
    expect(hub.setSettings).not.toHaveBeenCalled()
    hub.getSettings.mockResolvedValue(baseSettings)
    await act(() => vi.advanceTimersByTimeAsync(3000))
    vi.useRealTimers()
    expect(screen.getByRole('navigation', { name: 'Games' })).toBeTruthy()
    vi.restoreAllMocks()
  })
})

describe('code that cannot be loaded', () => {
  it('says what to do after a few attempts, and opens as soon as it can', async () => {
    const hub = await mount()
    const { act } = await import('@testing-library/react')
    cleanup()
    vi.resetModules()
    vi.useFakeTimers()
    const failed = new Error('Cannot find module')
    const calls = [hub.getSettings, hub.getSettingsFile, hub.getSources, hub.getImageProgress]
    for (const call of calls) call.mockRejectedValue(failed)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { default: App } = await import('../../src/renderer/src/App')
    render(<App />)
    await act(() => vi.advanceTimersByTimeAsync(10_000))
    expect(screen.getByRole('alert').textContent).toMatch(
      /could not load all its files.*antivirus.*open it again/i
    )
    hub.getSettings.mockResolvedValue(baseSettings)
    await act(() => vi.advanceTimersByTimeAsync(3000))
    vi.useRealTimers()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole('navigation', { name: 'Games' })).toBeTruthy()
    vi.restoreAllMocks()
  })
})

describe('settings of the earlier version in use by another program', () => {
  it('says so, tries again and then shows the real ones', async () => {
    const hub = await mount()
    const { act } = await import('@testing-library/react')
    cleanup()
    vi.resetModules()
    vi.useFakeTimers()
    hub.getWaitingForOldSettings.mockResolvedValue(true)
    const { default: App } = await import('../../src/renderer/src/App')
    render(<App />)
    await act(() => vi.advanceTimersByTimeAsync(100))
    expect(screen.getByRole('alert').textContent).toMatch(
      /earlier version.*in use by another program/i
    )
    expect(document.documentElement.dataset.theme).toBe('cinematico')
    hub.getWaitingForOldSettings.mockResolvedValue(false)
    hub.getSettings.mockResolvedValue({ ...baseSettings, theme: 'jade' })
    await act(() => vi.advanceTimersByTimeAsync(3000))
    vi.useRealTimers()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(document.documentElement.dataset.theme).toBe('jade')
  })
})

describe('updating', () => {
  const settingsPage = (): void =>
    void fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
  it('"Update all" is busy while a refresh runs, whoever started it', async () => {
    const hub = await mount()
    const { act } = await import('@testing-library/react')
    settingsPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Update all' }))
    expect(hub.refreshAll).toHaveBeenCalledTimes(1)
    const tell = hub.onRefreshing.mock.calls[0][0]
    act(() => tell(true))
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Updating…' }).disabled).toBe(true)
    act(() => tell(false))
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Update all' }).disabled).toBe(
      false
    )
  })
  it('says when it could not start, also after switching a source on', async () => {
    const hub = await mount({ settings: { disabledProviders: ['hsr.tier.game8'] } })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    hub.refreshAll.mockRejectedValue(new Error('x'))
    settingsPage()
    fireEvent.click(await screen.findByRole('checkbox', { name: /Game8 \(tier list\)$/ }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/could not start/)
    vi.restoreAllMocks()
  })
  it('the sidebar has the time of the last update and the sources left behind', async () => {
    const fetchedAt = new Date().toISOString()
    await mount({
      snapshot: [
        { state: src({ fetchedAt }), data: chars },
        {
          state: src({
            providerId: 'hsr.tier.game8',
            kind: 'tier',
            label: 'Game8',
            state: 'saved',
            error: 'x'
          }),
          data: tierList('Game8', ['Alpha'])
        }
      ]
    })
    const side = document.querySelector<HTMLElement>('.sidebar')!
    expect(await within(side).findByText(/^Updated at/)).toBeTruthy()
    expect(within(side).getByText(/^Updated at \d{2}:\d{2} · 1 source not updated$/)).toBeTruthy()
  })
})

describe('search in the characters', () => {
  const box = (): HTMLInputElement =>
    screen.getByRole<HTMLInputElement>('searchbox', { name: 'Search characters' })
  const names = (): string[] =>
    ['Alpha', 'Béta Növa'].filter((n) => screen.queryByRole('button', { name: `${n}, not owned` }))
  const search = (value: string): void => void fireEvent.change(box(), { target: { value } })
  const snapshot = [
    {
      state: src({}),
      data: [
        { ...chars[0], aliases: ['Splash Queen'] },
        { ...chars[1], name: 'Béta Növa' }
      ]
    }
  ]

  it('finds names and other names, whatever accents, case and spaces', async () => {
    await mount({ snapshot })
    await screen.findByRole('button', { name: 'Alpha, not owned' })
    expect(names()).toHaveLength(2)
    search('beta-NO')
    expect(names()).toEqual(['Béta Növa'])
    search('splashq')
    expect(names()).toEqual(['Alpha'])
    search('  ')
    expect(names()).toHaveLength(2)
    search('zzz')
    expect(names()).toEqual([])
    expect(screen.getByText('No character matches “zzz”.').getAttribute('role')).toBe('status')
    search('★')
    expect(names()).toEqual([])
  })
  it('stays when coming back from a character and goes with the game', async () => {
    await mount({ snapshot })
    await screen.findByRole('button', { name: 'Alpha, not owned' })
    search('alp')
    fireEvent.click(screen.getByRole('button', { name: 'Alpha, not owned' }))
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(box().value).toBe('alp')
    fireEvent.click(screen.getByRole('button', { name: /Zenless/ }))
    fireEvent.click(screen.getByRole('button', { name: /Star Rail/ }))
    expect(box().value).toBe('')
  })
})

it('Settings show the cache folder and open it', async () => {
  const hub = await mount()
  fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
  expect(await screen.findByText('C:\\data\\gacha-hub')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Open cache folder' }))
  expect(hub.openCacheDir).toHaveBeenCalledWith()
})

describe('only the sources cannot be loaded', () => {
  it('says the same, above the saved copies, until they can', async () => {
    const hub = await mount()
    const { act } = await import('@testing-library/react')
    await screen.findByText('Alpha')
    const tell = hub.onSourcesNotLoaded.mock.calls[0][0]
    act(() => tell(true))
    expect(screen.getByRole('alert').textContent).toMatch(
      /could not load all its files.*antivirus.*open it again/i
    )
    expect(screen.getByText('Alpha')).toBeTruthy()
    act(() => tell(false))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('says so also when it was found out before the page was ready', async () => {
    const hub = await mount()
    cleanup()
    vi.resetModules()
    hub.getSourcesNotLoaded.mockResolvedValue(true)
    const { default: App } = await import('../../src/renderer/src/App')
    render(<App />)
    expect((await screen.findByRole('alert')).textContent).toMatch(/could not load all its files/i)
  })
})

describe('shell', () => {
  it('changing theme in Settings sets data-theme and persists it', async () => {
    const hub = await mount()
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(await screen.findByRole('radio', { name: 'Tactical' }))
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('tattico'))
    await waitFor(() => expect(hub.setSettings).toHaveBeenCalledWith({ theme: 'tattico' }))
  })

  it('the theme picker is one radio group with a swatch in the colours of each theme', async () => {
    await mount({ settings: { theme: 'collezione' } })
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    const radios = within(
      await screen.findByRole('radiogroup', { name: 'Theme' })
    ).getAllByRole<HTMLInputElement>('radio')
    expect(radios.filter((r) => r.checked).map((r) => r.value)).toEqual(['collezione'])
    expect(new Set(radios.map((r) => r.name)).size).toBe(1)
    for (const r of radios) {
      const swatch = r.closest('label')!.querySelector<HTMLElement>('.theme-swatch')!
      expect(swatch.dataset.theme).toBe(r.value)
      expect(swatch.getAttribute('aria-hidden')).toBe('true')
    }
  })

  describe('animated themes', () => {
    beforeEach(() => {
      vi.stubGlobal('matchMedia', () => ({
        matches: false,
        addEventListener: () => {},
        removeEventListener: () => {}
      }))
      // the scene itself is tested in scene.test.tsx
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    })
    afterEach(() => {
      vi.restoreAllMocks()
      vi.unstubAllGlobals()
    })
    const root = document.documentElement

    it('each game opens in its own, light when asked', async () => {
      await mount({ settings: { followGame: true, light: true, theme: 'jade' } })
      expect(root.dataset.theme).toBe('express')
      expect(root.hasAttribute('data-light')).toBe(true)
      expect(document.querySelector('.scene')).toBeTruthy()
      expect(document.querySelector('.game-cover')).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: /Silver Palace/ }))
      expect(root.dataset.theme).toBe('silver')
    })

    it('the other themes have no light version and no scene', async () => {
      await mount({ settings: { light: true, theme: 'jade' } })
      expect(root.dataset.theme).toBe('jade')
      expect(root.hasAttribute('data-light')).toBe(false)
      expect(root.hasAttribute('data-animated')).toBe(false)
      expect(document.querySelector('.scene')).toBeNull()
    })

    it('an added game opens in the theme picked in Settings', async () => {
      const games = [{ id: 'x-echocalypse' as const, name: 'Echocalypse', color: '#888888' }]
      await mount({
        settings: { followGame: true, theme: 'jade', lastGame: 'x-echocalypse', games }
      })
      expect(root.dataset.theme).toBe('jade')
    })

    it.each([
      [/^Follow the game/, { followGame: false }],
      [/^Light version/, { light: true }],
      [/^Movement/, { motion: false }],
      [/^Fade from one page/, { pageFade: false }],
      [/^Cards and lists/, { listMotion: false }]
    ])('the switch %s is saved', async (name, patch) => {
      const hub = await mount({ settings: { followGame: true } })
      fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
      fireEvent.click(await screen.findByRole('checkbox', { name }))
      expect(hub.setSettings).toHaveBeenCalledWith(patch)
    })

    it('the effect of a change of page can be chosen, unless nothing moves', async () => {
      const hub = await mount({ settings: { followGame: true } })
      fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
      const effect = await screen.findByRole<HTMLSelectElement>('combobox', { name: /^Effect of/ })
      fireEvent.change(effect, { target: { value: 'never' } })
      expect(hub.setSettings).toHaveBeenCalledWith({ pageEffect: 'never' })
      fireEvent.click(screen.getByRole('checkbox', { name: /^Movement/ }))
      await waitFor(() => expect(effect.disabled).toBe(true))
    })

    it('a theme picked for a game that has its own stops following', async () => {
      const hub = await mount({ settings: { followGame: true } })
      fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
      fireEvent.click(await screen.findByRole('radio', { name: 'Ruby' }))
      expect(root.dataset.theme).toBe('ruby')
      await waitFor(() =>
        expect(hub.setSettings).toHaveBeenCalledWith({ theme: 'ruby', followGame: false })
      )
    })
  })

  it('"Back" and "Open on Prydwen" share the quiet shell button', async () => {
    await mount()
    fireEvent.click(await screen.findByRole('button', { name: 'Alpha, not owned' }))
    expect(screen.getByRole('button', { name: 'Back' }).className).toBe('shell-button')
    fireEvent.click(screen.getByRole('button', { name: 'Tier list' }))
    expect(screen.getByRole('button', { name: 'Open on Prydwen' }).className).toBe('shell-button')
  })

  it('applies the saved theme at startup', async () => {
    await mount({ settings: { theme: 'collezione' } })
    expect(document.documentElement.dataset.theme).toBe('collezione')
  })

  it('the Collection shelf opens another character from the detail', async () => {
    const hub = await mount({ settings: { theme: 'collezione' } })
    fireEvent.click(await screen.findByRole('button', { name: 'Alpha, not owned' }))
    expect(screen.getByRole('heading', { level: 2, name: 'Alpha' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Beta, not owned' }))
    expect(screen.getByRole('heading', { level: 2, name: 'Beta' })).toBeTruthy()
    await waitFor(() => expect(hub.getBuild).toHaveBeenLastCalledWith('hsr', '2'))
  })

  it('shows the saved build while the source is being asked', async () => {
    const hub = await mount()
    hub.getBuild.mockReturnValue(new Promise(() => {}))
    hub.getSavedBuild.mockResolvedValue({
      state: src({ providerId: 'hsr.build.1', kind: 'build', state: 'saved' }),
      data: null
    })
    fireEvent.click(await screen.findByRole('button', { name: 'Alpha, not owned' }))
    await waitFor(() => expect(hub.getSavedBuild).toHaveBeenCalledWith('hsr', '1'))
    await waitFor(() => expect(screen.queryByText(/Loading build/)).toBeNull())
  })

  it('changes of view fade, unless less motion or no fade is wanted', async () => {
    const start = vi.fn((change: () => Promise<void>) => {
      const done = change()
      return { ready: done, finished: done, updateCallbackDone: done }
    })
    Object.assign(document, { startViewTransition: start })
    try {
      for (const [reduced, pageFade] of [
        [false, true],
        [true, true],
        [false, false]
      ]) {
        start.mockClear()
        vi.stubGlobal('matchMedia', () => ({ matches: reduced }))
        await mount({ settings: { pageFade } })
        fireEvent.click(await screen.findByRole('button', { name: 'Alpha, not owned' }))
        expect(screen.getByRole('heading', { level: 2, name: 'Alpha' })).toBeTruthy()
        expect(start).toHaveBeenCalledTimes(reduced || !pageFade ? 0 : 1)
        cleanup()
      }
    } finally {
      delete (document as { startViewTransition?: unknown }).startViewTransition
    }
  })

  it('the build of an open character is asked for again after a refresh, and a failure is told', async () => {
    const { act } = await import('@testing-library/react')
    const hub = await mount()
    fireEvent.click(await screen.findByRole('button', { name: 'Alpha, not owned' }))
    await waitFor(() => expect(hub.getBuild).toHaveBeenCalledTimes(1))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    hub.getBuild.mockRejectedValueOnce(new Error('files held'))
    const arrive = hub.onSource.mock.calls[0][0]
    act(() => arrive(src({ fetchedAt: '2026-12-10T16:30:00.000Z' }), chars))
    await waitFor(() => expect(hub.getBuild).toHaveBeenCalledTimes(2))
    expect(await screen.findByText('Source unreachable')).toBeTruthy()
    vi.restoreAllMocks()
  })

  it('the page of a character says what the tier list ranks, in full', async () => {
    const alpha = { ...chars[0], aliases: ['Splash Queen', 'Rose'] }
    await mount({
      snapshot: [
        { state: src({}), data: [alpha, chars[1]] },
        {
          state: src({ providerId: 'hsr.tier.game8', kind: 'tier', label: 'Game8' }),
          data: tierList('Game8', ['Splash Queen', 'Rose', 'Beta'])
        }
      ]
    })
    fireEvent.click(await screen.findByRole('button', { name: 'Tier list' }))
    fireEvent.click(await screen.findByRole('button', { name: /^Alpha, Splash Queen, Rose/ }))
    expect(await screen.findByText('Splash Queen, Rose')).toBeTruthy()
  })

  it('saved source shows "is not responding" and the date', async () => {
    await mount({ snapshot: [{ state: src({ state: 'saved', error: 'timeout' }), data: chars }] })
    const el = await screen.findByText(/is not responding/)
    expect(el.textContent).toContain('Copy from')
    expect(el.textContent).toContain('10/12/2026')
    expect(el.textContent).toContain('StarRailRes')
  })

  it('a saved copy shown before the network answers does not blame the source', async () => {
    await mount({ snapshot: [{ state: src({ state: 'saved' }), data: chars }] })
    expect((await screen.findByText(/Copy from/)).textContent).toBe('Copy from 10/12/2026')
  })

  it('error source shows "unavailable"', async () => {
    await mount({
      snapshot: [{ state: src({ state: 'error', fetchedAt: undefined, error: 'x' }), data: null }]
    })
    expect(await screen.findByText('StarRailRes unavailable')).toBeTruthy()
  })

  it('fresh source shows the time, or the date when it was not today', async () => {
    await mount({
      snapshot: [{ state: src({ fetchedAt: new Date().toISOString() }), data: chars }]
    })
    expect((await screen.findAllByText(/^Updated at \d{2}:\d{2}$/)).length).toBeGreaterThan(0)
    cleanup()
    await mount()
    expect((await screen.findAllByText('Updated on 10/12/2026')).length).toBeGreaterThan(0)
  })

  it.each([
    ['not-found', 'Not found on StarRailRes'],
    ['refused', 'StarRailRes refused the request'],
    ['unreachable', 'StarRailRes is not responding']
  ] as const)('a source with the problem %s says "%s"', async (errorCode, words) => {
    await mount({
      snapshot: [{ state: src({ state: 'saved', error: 'x', errorCode }), data: chars }]
    })
    expect((await screen.findByText(/Copy from/)).textContent).toBe(
      `Copy from 10/12/2026. ${words}`
    )
  })

  it('unimplemented game shows "Coming soon"', async () => {
    await mount({ soon: ['sp'] })
    fireEvent.click(screen.getByRole('button', { name: /Silver Palace/ }))
    expect(await screen.findByText('Coming soon')).toBeTruthy()
  })

  it('after "Clear cache" nothing of before stays on the page', async () => {
    const hub = await mount()
    const { act } = await import('@testing-library/react')
    await screen.findByRole('button', { name: 'Alpha, not owned' })
    act(() => hub.onCleared.mock.calls[0][0]())
    expect(screen.queryByRole('button', { name: 'Alpha, not owned' })).toBeNull()
    expect(screen.queryByText(/^Updated/)).toBeNull()
  })

  it('shows image progress in sidebar only while running', async () => {
    await mount({ progress: { done: 3, total: 10 } })
    // in the place of the last update: the list of games needs the room
    expect(
      (await screen.findByText('Images: 3/10')).closest('.sidebar-foot')!.querySelectorAll('p')
    ).toHaveLength(1)
    cleanup()
    await mount({ progress: { done: 10, total: 10 } })
    await new Promise((r) => setTimeout(r, 10))
    expect(screen.queryByText(/Images:/)).toBeNull()
  })
})

describe('tier tab', () => {
  const tier = (over: Partial<TierList>): TierList => ({
    source: 'Game8',
    sourceUrl: 'https://game8.co/x',
    modes: [
      {
        mode: 'Overall',
        tiers: ['S'],
        entries: [{ characterId: null, sourceName: 'Alpha', tier: 'S' }]
      }
    ],
    ...over
  })
  const snap = (t: TierList, id: string, label: string): { state: SourceState; data: unknown } => ({
    state: src({ providerId: id, kind: 'tier', label }),
    data: t
  })

  it('opens Prydwen through openExternal', async () => {
    const hub = await mount()
    fireEvent.click(screen.getByRole('button', { name: 'Tier list' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Open on Prydwen' }))
    expect(hub.openExternal).toHaveBeenCalledWith('https://www.prydwen.gg/star-rail/tier-list')
  })

  it('shows source date and stale warning for old sources', async () => {
    const old = tier({ sourceUpdated: '2020-01-01T00:00:00.000Z' })
    await mount({
      snapshot: [{ state: src({}), data: chars }, snap(old, 'hsr.tier.game8', 'Game8')]
    })
    fireEvent.click(screen.getByRole('button', { name: 'Tier list' }))
    expect(await screen.findByText(/Source updated on 01\/01\/2020/)).toBeTruthy()
    expect(screen.getByText('Possibly outdated')).toBeTruthy()
  })

  it('no stale warning for a recent source', async () => {
    const recent = tier({ sourceUpdated: new Date().toISOString() })
    await mount({
      snapshot: [{ state: src({}), data: chars }, snap(recent, 'hsr.tier.game8', 'Game8')]
    })
    fireEvent.click(screen.getByRole('button', { name: 'Tier list' }))
    await screen.findByText(/Source updated on/)
    expect(screen.queryByText('Possibly outdated')).toBeNull()
  })

  it('lists unrated characters', async () => {
    await mount({
      snapshot: [{ state: src({}), data: chars }, snap(tier({}), 'hsr.tier.game8', 'Game8')]
    })
    fireEvent.click(screen.getByRole('button', { name: 'Tier list' }))
    const group = await screen.findByRole('region', { name: 'Not rated yet' })
    expect(within(group).getByText('Beta')).toBeTruthy()
  })
})

describe('a game without an account', () => {
  const zed: Character = { ...ch('z1', 'Zed'), game: 'zzz', rarity: 0 }
  const snapshot = [
    { state: src({}), data: chars },
    { state: src({ providerId: 'zzz.characters', label: 'Enka' }), data: [zed] },
    {
      state: src({ providerId: 'zzz.tier.other', kind: 'tier', label: 'Other' }),
      data: tierList('Other', ['Zed'])
    }
  ]
  const tabs = (): (string | null)[] =>
    [...document.querySelectorAll('.tabs button')].map((b) => b.textContent)
  const zzz = (): void => void fireEvent.click(screen.getByRole('button', { name: /Zenless/ }))

  it('has the other tabs, and asks for the build of its own character', async () => {
    const hub = await mount({ snapshot })
    expect(tabs()).toEqual(['Characters', 'Banners', 'Tier list', 'Guides', 'Codes', 'Account'])
    zzz()
    expect(tabs()).toEqual(['Characters', 'Banners', 'Tier list', 'Guides', 'Codes'])
    fireEvent.click(await screen.findByRole('button', { name: 'Zed, not owned' }))
    expect(hub.getBuild).toHaveBeenCalledWith('zzz', 'z1')
    fireEvent.click(screen.getByRole('button', { name: 'Tier list' }))
    expect(await screen.findByRole('region', { name: 'Tier S' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Open on Prydwen' })).toBeNull()
  })

  it('switching to it from Account lands on Characters', async () => {
    await mount({ snapshot })
    fireEvent.click(screen.getByRole('button', { name: 'Account' }))
    zzz()
    expect(await screen.findByRole('button', { name: 'Zed, not owned' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Characters' }).getAttribute('aria-current')).toBe(
      'true'
    )
  })
})

describe('data of earlier versions', () => {
  it('old Honkai Star Rail cache without the new fields still renders', async () => {
    const old = tierList('Game8', ['Alpha', 'New One'])
    old.modes[0].entries[1].sourceIcon = 'https://img.game8.co/1/a.png/show'
    expect(CharacterListSchema.parse(chars)).toEqual(chars)
    expect(TierListSchema.parse(old)).toEqual(old)
    // Beebom answers first
    await mount({
      snapshot: [
        { state: src({}), data: chars },
        {
          state: src({ providerId: 'hsr.tier.beebom', kind: 'tier', label: 'Beebom' }),
          data: tierList('Beebom', ['Alpha'])
        },
        { state: src({ providerId: 'hsr.tier.game8', kind: 'tier', label: 'Game8' }), data: old }
      ]
    })
    expect(await screen.findByRole('button', { name: 'Alpha, not owned' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Tier list' }))
    const sources = within(await screen.findByRole('group', { name: 'Source' })).getAllByRole(
      'button'
    )
    expect(sources.map((b) => b.textContent)).toEqual(['Game8', 'Beebom', 'Compare'])
    const row = screen.getByRole('region', { name: 'Tier S' })
    expect(within(row).getByText('Alpha')).toBeTruthy()
    expect(within(row).getByText('New One')).toBeTruthy()
    expect(document.body.innerHTML).not.toContain('img.game8.co')
  })
})

describe('settings', () => {
  it('switches one source', async () => {
    const hub = await mount()
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(await screen.findByRole('checkbox', { name: /StarRailRes(?! \(build)/ }))
    await waitFor(() => expect(hub.setSource).toHaveBeenCalledWith('hsr.characters', false))
  })

  it('Clear cache asks for confirmation', async () => {
    const hub = await mount()
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    const confirm = vi.fn(() => false)
    vi.stubGlobal('confirm', confirm)
    const clear = await screen.findByRole('button', { name: 'Clear cache' })
    expect(clear.className).toBe('shell-button')
    fireEvent.click(clear)
    expect(confirm).toHaveBeenCalled()
    expect(hub.clearCache).not.toHaveBeenCalled()
    confirm.mockReturnValue(true)
    fireEvent.click(screen.getByRole('button', { name: 'Clear cache' }))
    await waitFor(() => expect(hub.clearCache).toHaveBeenCalled())
  })
})

describe('theme picker', () => {
  const open = async (
    o: Opts = {}
  ): Promise<{ hub: Awaited<ReturnType<typeof mount>>; pick: (name: string) => void }> => {
    const hub = await mount(o)
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    await screen.findByRole('radiogroup', { name: 'Theme' })
    return { hub, pick: (name) => fireEvent.click(screen.getByRole('radio', { name })) }
  }
  const shown = (): string | undefined => document.documentElement.dataset.theme

  it('previews every theme passed and saves only the last one', async () => {
    const { hub, pick } = await open()
    for (const [name, id] of [
      ['Collection', 'collezione'],
      ['Tactical', 'tattico'],
      ['Ruby', 'ruby']
    ]) {
      pick(name)
      expect(shown()).toBe(id)
    }
    expect(hub.setSettings).not.toHaveBeenCalled()
    await waitFor(() => expect(hub.setSettings).toHaveBeenCalled())
    expect(hub.setSettings.mock.calls).toEqual([[{ theme: 'ruby' }]])
    expect(shown()).toBe('ruby')
  })

  it('saves at once when the focus leaves the group, not when it moves inside it', async () => {
    const { hub, pick } = await open()
    pick('Ruby')
    const ruby = screen.getByRole('radio', { name: 'Ruby' })
    fireEvent.blur(ruby, { relatedTarget: screen.getByRole('radio', { name: 'Tactical' }) })
    expect(hub.setSettings).not.toHaveBeenCalled()
    fireEvent.blur(ruby, { relatedTarget: screen.getByRole('button', { name: 'Clear cache' }) })
    expect(hub.setSettings).toHaveBeenCalledWith({ theme: 'ruby' })
  })

  it.each([
    [
      'another page opens',
      () => fireEvent.click(screen.getByRole('button', { name: /Silver Palace/ }))
    ],
    ['the window closes', () => fireEvent(window, new Event('pagehide'))]
  ])('saves when %s', async (_name, leave) => {
    const { hub, pick } = await open()
    pick('Ruby')
    leave()
    expect(hub.setSettings).toHaveBeenCalledWith({ theme: 'ruby' })
  })

  it('goes back to the saved theme when saving fails', async () => {
    const { hub, pick } = await open()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    hub.setSettings.mockRejectedValue(new Error('disk full'))
    pick('Ruby')
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Your last change could not be saved.'
    )
    expect(shown()).toBe('cinematico')
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Cinematic' }).checked).toBe(true)
    vi.restoreAllMocks()
  })
})

describe('a change that cannot be saved', () => {
  const failing = async (o: Opts = {}): Promise<Awaited<ReturnType<typeof mount>>> => {
    const hub = await mount(o)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    hub.setSettings.mockRejectedValue(new Error('disk full'))
    hub.setSource.mockRejectedValue(new Error('disk full'))
    hub.setOwned.mockRejectedValue(new Error('disk full'))
    return hub
  }
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('a source switch goes back, without refreshing; the message leaves with the next good save', async () => {
    const hub = await failing({ settings: { disabledProviders: ['hsr.tier.game8'] } })
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    const box = await screen.findByRole<HTMLInputElement>('checkbox', {
      name: /Game8 \(tier list\)$/
    })
    fireEvent.click(box)
    await screen.findByRole('alert')
    expect(box.checked).toBe(false)
    expect(screen.queryByText(/Source switched on/)).toBeNull()
    expect(hub.refreshAll).not.toHaveBeenCalled()
    hub.setSource.mockResolvedValue({ ...baseSettings, disabledProviders: [] })
    fireEvent.click(box)
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    expect(box.checked).toBe(true)
  })

  it('"Owned" goes back', async () => {
    const hub = await failing()
    fireEvent.click(await screen.findByRole('button', { name: 'Alpha, not owned' }))
    const own = screen.getByRole('button', { name: 'Owned' })
    fireEvent.click(own)
    await screen.findByRole('alert')
    expect(hub.setOwned).toHaveBeenCalledWith('hsr', '1', true)
    expect(own.getAttribute('aria-pressed')).toBe('false')
    hub.setOwned.mockResolvedValue({ ...baseSettings, owned: { hsr: ['1'] } })
    fireEvent.click(own)
    await waitFor(() => expect(own.getAttribute('aria-pressed')).toBe('true'))
  })

  it('the game opened and the music settings say so too', async () => {
    const hub = await failing({ soon: ['sp'] })
    fireEvent.click(screen.getByRole('button', { name: /Silver Palace/ }))
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByText('Coming soon')).toBeTruthy()
    hub.setSettings.mockResolvedValue(baseSettings)
    fireEvent.click(screen.getByRole('button', { name: /Star Rail/ }))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    hub.setSettings.mockRejectedValue(new Error('disk full'))
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    expect(await screen.findByRole('alert')).toBeTruthy()
  })

  it('"Clear cache" says when something is left', async () => {
    const hub = await failing()
    vi.stubGlobal('confirm', () => true)
    hub.clearCache.mockRejectedValue(new Error('EBUSY'))
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Clear cache' }))
    expect(await screen.findByText('The cache could not be cleared completely.')).toBeTruthy()
    hub.clearCache.mockRejectedValue(
      new Error(`Error invoking remote method 'hub:clearCache': Error: x: ${DISK_STUCK}`)
    )
    fireEvent.click(screen.getByRole('button', { name: 'Clear cache' }))
    expect(
      await screen.findByText(/completely\. The disk is not answering: close Gacha Hub/)
    ).toBeTruthy()
  })
})

describe('"Clear cache" at work', () => {
  it('says so and cannot be pressed again until it ends', async () => {
    const hub = await mount()
    vi.stubGlobal('confirm', () => true)
    let end: () => void = () => {}
    hub.clearCache.mockImplementation(() => new Promise<void>((r) => (end = r)))
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Clear cache' }))
    const busy = await screen.findByRole<HTMLButtonElement>('button', { name: 'Clearing…' })
    expect(busy.disabled).toBe(true)
    fireEvent.click(busy)
    expect(hub.clearCache).toHaveBeenCalledTimes(1)
    end()
    expect(
      (await screen.findByRole<HTMLButtonElement>('button', { name: 'Clear cache' })).disabled
    ).toBe(false)
  })

  it('goes on, and its result is kept, while another page is open', async () => {
    const hub = await mount()
    vi.stubGlobal('confirm', () => true)
    let fail: (e: Error) => void = () => {}
    hub.clearCache.mockImplementation(() => new Promise<void>((_, r) => (fail = r)))
    const leave = (): void =>
      void fireEvent.click(
        within(screen.getByRole('navigation', { name: 'Games' })).getAllByRole('button')[0]
      )
    const settings = (): void =>
      void fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    settings()
    fireEvent.click(await screen.findByRole('button', { name: 'Clear cache' }))
    leave()
    await waitFor(() => expect(screen.queryByText('Clearing…')).toBeNull())
    settings()
    expect(
      (await screen.findByRole<HTMLButtonElement>('button', { name: 'Clearing…' })).disabled
    ).toBe(true)
    leave()
    fail(new Error('EBUSY'))
    settings()
    expect(await screen.findByText('The cache could not be cleared completely.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Clear cache' })).toBeTruthy()
  })
})

describe('tier lists that arrive one at a time', () => {
  const list = (source: string, modes: string[]): TierList => ({
    source,
    sourceUrl: 'https://x.test',
    modes: modes.map((mode) => ({
      mode,
      tiers: ['S'],
      entries: [{ characterId: null, sourceName: `${source} ${mode}`, tier: 'S' }]
    }))
  })
  const state = (id: string): SourceState => src({ providerId: id, kind: 'tier', label: id })
  const pressed = (name: string): string | null =>
    screen.getByRole('button', { name }).getAttribute('aria-pressed')
  const open = async (): Promise<(id: string, data: TierList) => void> => {
    const hub = await mount({
      snapshot: [
        { state: src({}), data: chars },
        { state: state('hsr.tier.beebom'), data: list('Beebom', ['Overall', 'Boss']) }
      ]
    })
    fireEvent.click(screen.getByRole('button', { name: 'Tier list' }))
    await screen.findByText('Beebom Overall')
    const [[emit]] = hub.onSource.mock.calls as unknown as [
      [(s: SourceState, data: unknown) => void]
    ]
    const { act } = await import('@testing-library/react')
    return (id, data) => act(() => emit(state(id), data))
  }

  it('one that comes first in the order does not take the place of the one on screen', async () => {
    const arrive = await open()
    arrive('hsr.tier.game8', list('Game8', ['DPS']))
    expect(pressed('Beebom')).toBe('true')
    expect(screen.getByText('Beebom Overall')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Game8' }))
    expect(screen.getByText('Game8 DPS')).toBeTruthy()
  })
  it('the mode stays the same when the fresh list has them in another order, or one more', async () => {
    const arrive = await open()
    fireEvent.click(screen.getByRole('button', { name: 'Boss' }))
    arrive('hsr.tier.game8', list('Game8', ['DPS']))
    arrive('hsr.tier.beebom', list('Beebom', ['New', 'Boss', 'Overall']))
    expect(screen.getByText('Beebom Boss')).toBeTruthy()
    arrive('hsr.tier.beebom', list('Beebom', ['New', 'Overall']))
    expect(screen.getByText('Beebom New')).toBeTruthy()
  })
  it('a list on trial says so, explains itself and is not compared', async () => {
    const arrive = await open()
    const trial = list('Gacha Hub', ['DPS'])
    trial.modes[0].entries[0].doubt = 'Hard to say.'
    const experimental = { about: ['Made here.'], basis: '', checks: ['New: someone.'] }
    arrive('hsr.tier.calculated', { ...trial, experimental })
    expect(screen.queryByRole('button', { name: 'Compare' })).toBeNull()
    expect(screen.queryByText('Made here.')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Gacha Hub' }))
    expect(screen.getByText('Made here.')).toBeTruthy()
    expect(screen.getByText('Rough estimate').title).toBe('Hard to say.')
    expect(screen.getByText('New: someone.')).toBeTruthy()
    expect(screen.getByText('Gacha Hub DPS. Hard to say.')).toBeTruthy()
  })
  it('also the first mode, when it was not chosen', async () => {
    const arrive = await open()
    arrive('hsr.tier.beebom', list('Beebom', ['New', 'Overall']))
    expect(screen.getByText('Beebom Overall')).toBeTruthy()
  })
})

describe('music in the shell', () => {
  it('the player stays the same through tabs, settings and themes', async () => {
    const hub = await mount({
      settings: { music: { enabled: true, volume: 50, dir: '', source: {}, customPlaylists: {} } }
    })
    const frame = (): Element | null => document.querySelector('iframe')
    await waitFor(() => expect(frame()).not.toBeNull())
    const before = frame()
    fireEvent.click(screen.getByRole('button', { name: 'Codes' }))
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(await screen.findByRole('radio', { name: 'Tactical' }))
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('tattico'))
    expect(frame()).toBe(before)
    expect(hub.listTracks).toHaveBeenCalledTimes(1)
  })

  it('Settings shows, changes and opens the music folder', async () => {
    const hub = await mount()
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    expect(await screen.findByText('C:\\Music\\GachaHub')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Open folder' }))
    expect(hub.openMusicDir).toHaveBeenCalled()
    hub.getMusicDir.mockResolvedValue('D:\\OST')
    fireEvent.click(screen.getByRole('button', { name: 'Change folder' }))
    expect(await screen.findByText('D:\\OST')).toBeTruthy()
    await waitFor(() => expect(hub.listTracks).toHaveBeenCalledTimes(2))
  })

  it('says when the folder cannot be opened', async () => {
    const hub = await mount()
    hub.openMusicDir.mockRejectedValue(new Error('x'))
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Open folder' }))
    expect(await screen.findByText('The music folder could not be opened.')).toBeTruthy()
  })
})

describe('account source', () => {
  const account = {
    state: src({ providerId: 'hsr.account', kind: 'account', label: 'Mihomo' }),
    data: { game: 'hsr', uid: '800000000', nickname: 'N', level: 1, characters: [{ id: '1' }] }
  }
  const snapshot = [{ state: src({}), data: chars }, account]

  it('showcase marks owned when enabled', async () => {
    await mount({ snapshot, settings: { uid: { hsr: '800000000' } } })
    expect(await screen.findByRole('button', { name: 'Alpha' })).toBeTruthy()
  })

  it('disabled hsr.account: no owned from showcase, no auto-link', async () => {
    const hub = await mount({
      snapshot,
      settings: { uid: { hsr: '800000000' }, disabledProviders: ['hsr.account'] }
    })
    await screen.findByRole('button', { name: 'Alpha, not owned' })
    await new Promise((r) => setTimeout(r, 10))
    expect(screen.queryByRole('button', { name: 'Alpha' })).toBeNull()
    expect(hub.linkAccount).not.toHaveBeenCalled()
  })

  it('auto-link runs once under StrictMode', async () => {
    const hub = await mount({
      strict: true,
      snapshot: [{ state: src({}), data: chars }],
      settings: { uid: { hsr: '800000000' } }
    })
    await waitFor(() => expect(hub.linkAccount).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 20))
    expect(hub.linkAccount).toHaveBeenCalledTimes(1)
  })

  it('Mihomo is listed in settings', async () => {
    await mount()
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    expect(await screen.findByRole('checkbox', { name: /Mihomo/ })).toBeTruthy()
  })
})

describe('re-enabling a source', () => {
  it('shows the hint and triggers refreshAll', async () => {
    const hub = await mount({ settings: { disabledProviders: ['hsr.tier.game8'] } })
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(await screen.findByRole('checkbox', { name: /Game8 \(tier list\)$/ }))
    expect(await screen.findByText(/Source switched on/)).toBeTruthy()
    expect(hub.refreshAll).toHaveBeenCalled()
  })

  it('calls refreshAll only after the switch is saved', async () => {
    const hub = await mount({ settings: { disabledProviders: ['hsr.tier.game8'] } })
    let release: (v: Settings) => void = () => {}
    hub.setSource.mockImplementationOnce(() => new Promise<Settings>((r) => (release = r)))
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(await screen.findByRole('checkbox', { name: /Game8 \(tier list\)$/ }))
    await new Promise((r) => setTimeout(r, 20))
    expect(hub.refreshAll).not.toHaveBeenCalled()
    release({ ...baseSettings, disabledProviders: [] })
    await waitFor(() => expect(hub.refreshAll).toHaveBeenCalled())
  })
})

describe('personal playlists in Settings', () => {
  const MINE = 'PLrW30tpD-i8bRl9xA9ePetuNhKW6SOJd3'
  const field = (name: string): HTMLInputElement =>
    screen.getByRole<HTMLInputElement>('textbox', { name: `Your YouTube playlist for ${name}` })
  const save = (name: string): void =>
    void fireEvent.click(within(field(name).closest('form')!).getByRole('button', { name: 'Save' }))
  const open = async (o: Opts = {}): Promise<Awaited<ReturnType<typeof mount>>> => {
    const hub = await mount(o)
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    return hub
  }

  it('says that saving switches the game to YouTube', async () => {
    await open()
    expect(screen.getByText(/switches that game to YouTube/)).toBeTruthy()
  })

  it('one field per game, the current game first', async () => {
    await open({ settings: { lastGame: 'czn' } })
    const names = screen.getAllByRole('textbox', { name: /Your YouTube playlist for/ })
    expect(names).toHaveLength(10)
    expect(names[0]).toBe(field('Chaos Zero Nightmare'))
  })

  it('saves only the id and chooses YouTube for that game', async () => {
    const hub = await open()
    fireEvent.change(field('Silver Palace'), {
      target: { value: `https://www.youtube.com/playlist?list=${MINE}` }
    })
    save('Silver Palace')
    await screen.findByText('Saved')
    expect(hub.setSettings).toHaveBeenLastCalledWith({
      music: { customPlaylists: { sp: MINE }, source: { sp: 'youtube' } }
    })
  })

  it('a wrong link shows why, next to its field, and saves nothing', async () => {
    const hub = await open()
    fireEvent.change(field('Arknights'), { target: { value: 'https://youtu.be/GxT66LIBcE8' } })
    save('Arknights')
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe('This link has no playlist')
    expect(field('Arknights').getAttribute('aria-describedby')).toBe(alert.id)
    expect(field('Arknights').getAttribute('aria-invalid')).toBe('true')
    expect(hub.setSettings).not.toHaveBeenCalled()
  })

  it('goes back to the official playlist; a game without one removes its own', async () => {
    const music = { ...baseSettings.music, customPlaylists: { hsr: MINE, sp: MINE } }
    const hub = await open({ settings: { music } })
    expect(field('Honkai Star Rail').value).toBe(MINE)
    expect(screen.getByRole('button', { name: 'Remove' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Use the official playlist' }))
    await waitFor(() => expect(field('Honkai Star Rail').value).toBe(''))
    expect(hub.setSettings).toHaveBeenLastCalledWith({ music: { customPlaylists: { hsr: '' } } })
  })

  it('a save that fails does not say Saved', async () => {
    const hub = await open()
    hub.setSettings.mockRejectedValueOnce(new Error('disk'))
    fireEvent.change(field('Arknights'), { target: { value: MINE } })
    save('Arknights')
    await screen.findByText('Your last change could not be saved.')
    expect(screen.queryByText('Saved')).toBeNull()
  })
})

describe('the tier list keeps its place', () => {
  const ak = (id: string, name: string): Character => ({ ...ch(id, name), game: 'ak' })
  const akList = (source: string, tiers: Record<string, [string, string][]>): TierList => ({
    source,
    sourceUrl: 'https://x.test',
    modes: Object.entries(tiers).map(([mode, entries]) => ({
      mode,
      tiers: [...new Set(entries.map((e) => e[1]))],
      entries: entries.map(([sourceName, tier]) => ({ characterId: null, sourceName, tier }))
    }))
  })
  const tierSrc = (id: string, label: string): SourceState =>
    src({ providerId: id, kind: 'tier', label })
  const snapshot = [
    { state: src({}), data: chars },
    { state: tierSrc('hsr.tier.game8', 'Game8'), data: tierList('Game8', ['Alpha']) },
    {
      state: src({ providerId: 'ak.characters', label: 'Data' }),
      data: [ak('a', 'Aurora'), ak('b', 'Blaze')]
    },
    {
      state: tierSrc('ak.tier.pocketgamer', 'PocketGamer'),
      data: akList('PocketGamer', { Guard: [['Aurora', 'S']], Caster: [['Blaze', 'S']] })
    },
    {
      state: tierSrc('ak.tier.pockettactics', 'Pocket Tactics'),
      data: akList('Pocket Tactics', { Guard: [['Aurora', 'B']], Caster: [['Blaze', 'A']] })
    }
  ]
  const press = (name: string | RegExp): void =>
    void fireEvent.click(screen.getByRole('button', { name }))
  const pressed = (name: string): string | null =>
    screen.getByRole('button', { name }).getAttribute('aria-pressed')
  const main = (): HTMLElement => screen.getByRole('main')
  const compareGuards = async (): Promise<void> => {
    await mount({ snapshot, settings: { lastGame: 'ak' } })
    fireEvent.click(await screen.findByRole('button', { name: 'Tier list' }))
    press('Compare')
    press('Guard')
    press('Only differences')
    main().scrollTop = 420
    fireEvent.scroll(main())
  }
  const expectSame = (): void => {
    expect(['Compare', 'Guard', 'Only differences'].map(pressed)).toEqual(['true', 'true', 'true'])
    expect(screen.getByRole('table')).toBeTruthy()
    expect(main().scrollTop).toBe(420)
  }

  it('when a character is opened: Back returns to it', async () => {
    await compareGuards()
    press('Aurora, not owned')
    expect(screen.queryByRole('table')).toBeNull()
    expect(main().scrollTop).toBe(0)
    press('Back')
    expectSame()
  })

  it('over Settings, another tab and another game', async () => {
    await compareGuards()
    press('Settings')
    press('Arknights')
    expectSame()
    press('Characters')
    press('Tier list')
    expectSame()
    press(/Star Rail/)
    expect(main().scrollTop).toBe(0)
    press('Arknights')
    expectSame()
  })

  it('and Settings over an open character ends in the list too', async () => {
    await compareGuards()
    press('Aurora, not owned')
    press('Settings')
    press('Arknights')
    expectSame()
  })

  it('also the chosen source and mode', async () => {
    await mount({ snapshot, settings: { lastGame: 'ak' } })
    fireEvent.click(await screen.findByRole('button', { name: 'Tier list' }))
    press('Pocket Tactics')
    press('Caster')
    press('Characters')
    press('Tier list')
    expect(['Pocket Tactics', 'Caster', 'Compare'].map(pressed)).toEqual(['true', 'true', 'false'])
  })

  it('a character opened in the grid goes back to the grid', async () => {
    await mount({ snapshot, settings: { lastGame: 'ak' } })
    fireEvent.click(await screen.findByRole('button', { name: 'Aurora, not owned' }))
    press('Back')
    expect(screen.getByRole('button', { name: 'Characters' }).getAttribute('aria-current')).toBe(
      'true'
    )
  })

  const THEME_IDS: Settings['theme'][] = [
    'cinematico',
    'collezione',
    'tattico',
    'astral',
    'jade',
    'ruby'
  ]
  it.each(THEME_IDS)(
    '%s: Back gives the focus to the character that was opened, without scrolling',
    async (theme) => {
      await mount({ snapshot, settings: { lastGame: 'ak', theme } })
      const focus = vi.spyOn(HTMLElement.prototype, 'focus')
      const openAndBack = (): void => {
        press(/^Blaze/)
        expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy()
        press('Back')
        expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Blaze/ }))
        expect(focus).toHaveBeenLastCalledWith({ preventScroll: true })
      }
      await screen.findByRole('button', { name: /^Blaze/ })
      openAndBack()
      press('Tier list')
      press('Caster')
      openAndBack()
      press('Compare')
      openAndBack()
      focus.mockRestore()
    }
  )

  it('Back gives the focus to nobody when the character is not in the list any more', async () => {
    const hub = await mount({ snapshot, settings: { lastGame: 'ak' } })
    const { act } = await import('@testing-library/react')
    fireEvent.click(await screen.findByRole('button', { name: 'Tier list' }))
    press('Compare')
    press('Caster')
    press(/^Blaze/)
    const [[emit]] = hub.onSource.mock.calls as unknown as [
      [(s: SourceState, data: unknown) => void]
    ]
    act(() =>
      emit(
        snapshot[3].state,
        akList('PocketGamer', { Guard: [['Aurora', 'S']], Caster: [['Aurora', 'S']] })
      )
    )
    act(() =>
      emit(
        snapshot[4].state,
        akList('Pocket Tactics', { Guard: [['Aurora', 'S']], Caster: [['Aurora', 'S']] })
      )
    )
    press('Back')
    expect(screen.getByRole('table')).toBeTruthy()
    expect(document.activeElement).toBe(document.body)
  })

  it('a character that leaves the roster is closed, and does not open by itself when it returns', async () => {
    const hub = await mount({ snapshot, settings: { lastGame: 'ak' } })
    const { act } = await import('@testing-library/react')
    fireEvent.click(await screen.findByRole('button', { name: 'Blaze, not owned' }))
    const [[emit]] = hub.onSource.mock.calls as unknown as [
      [(s: SourceState, data: unknown) => void]
    ]
    const roster = (list: Character[]): void => act(() => emit(snapshot[2].state, list))
    roster([ak('a', 'Aurora')])
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull()
    roster([ak('a', 'Aurora'), ak('b', 'Blaze')])
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Blaze, not owned' })).toBeTruthy()
  })
})

describe('the character grid keeps its scroll', () => {
  const THEME_IDS: Settings['theme'][] = [
    'cinematico',
    'collezione',
    'tattico',
    'astral',
    'jade',
    'ruby'
  ]
  const LABELS = ['Cinematic', 'Collection', 'Tactical', 'Astral', 'Jade', 'Ruby']
  const snapshot = [
    { state: src({}), data: chars },
    {
      state: src({ providerId: 'ak.characters', label: 'Data' }),
      data: [{ ...ch('a', 'Aurora'), game: 'ak' }]
    }
  ]
  const press = (name: string | RegExp): void =>
    void fireEvent.click(screen.getByRole('button', { name }))
  const main = (): HTMLElement => screen.getByRole('main')
  const scrollTo = (top: number): void => {
    main().scrollTop = top
    fireEvent.scroll(main())
  }
  const searchFor = (value: string): void =>
    void fireEvent.change(screen.getByRole('searchbox'), { target: { value } })
  const start = async (theme: Settings['theme'] = 'jade'): Promise<void> => {
    await mount({ snapshot, settings: { theme } })
    await screen.findByRole('button', { name: /^Alpha/ })
  }

  it.each(THEME_IDS)(
    '%s: over an open character, another tab, another game and Settings',
    async (theme) => {
      await start(theme)
      scrollTo(420)
      press(/^Alpha/)
      scrollTo(0)
      press('Back')
      expect(main().scrollTop).toBe(420)
      press('Codes')
      scrollTo(10)
      press('Characters')
      expect(main().scrollTop).toBe(420)
      press('Arknights')
      expect(main().scrollTop).toBe(0)
      scrollTo(70)
      press(/Star Rail/)
      expect(main().scrollTop).toBe(420)
      press('Settings')
      scrollTo(5)
      press('Arknights')
      expect(main().scrollTop).toBe(70)
    }
  )

  it('a changed search text starts at the top, also when it goes back to the one before', async () => {
    await start()
    scrollTo(420)
    searchFor('a')
    expect(main().scrollTop).toBe(0)
    scrollTo(90)
    press('Codes')
    press('Characters')
    expect(main().scrollTop).toBe(90)
    searchFor('')
    expect(main().scrollTop).toBe(0)
  })

  it('the place in searched characters is not used for all of them', async () => {
    await start()
    searchFor('a')
    scrollTo(90)
    press('Arknights')
    press(/Star Rail/)
    expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('')
    expect(main().scrollTop).toBe(0)
  })

  it('another theme, with cards of another size, opens at the same part of the list', async () => {
    await start()
    let height = 4000
    vi.spyOn(main(), 'scrollHeight', 'get').mockImplementation(() => height)
    scrollTo(1000)
    press('Settings')
    fireEvent.click(screen.getByRole('radio', { name: new RegExp(LABELS[1]) }))
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('collezione'))
    height = 2000
    press(/Star Rail/)
    expect(main().scrollTop).toBe(500)
  })
})

it('the animation of the start can be switched off in the settings', async () => {
  const hub = await mount()
  fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
  const box = screen.getByRole('checkbox', { name: 'Animation when Gacha Hub starts' })
  expect((box as HTMLInputElement).checked).toBe(true)
  fireEvent.click(box)
  await waitFor(() => expect((box as HTMLInputElement).checked).toBe(false))
  expect(hub.setSettings).toHaveBeenCalledWith({ intro: false })
})

it('the voice of the start can be switched off alone, and its makers are named', async () => {
  const hub = await mount()
  fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
  const box = screen.getByRole('checkbox', { name: 'Voice in the animation' }) as HTMLInputElement
  expect(box.checked).toBe(true)
  expect(screen.getByText(/VOICEVOX:春日部つむぎ/)).toBeTruthy()
  fireEvent.click(box)
  await waitFor(() => expect(box.checked).toBe(false))
  expect(hub.setSettings).toHaveBeenCalledWith({ introVoice: false })
  fireEvent.click(screen.getByRole('checkbox', { name: 'Animation when Gacha Hub starts' }))
  await waitFor(() => expect(box.disabled).toBe(true))
})
