// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StrictMode } from 'react'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { Character, SourceState, TierList } from '../../src/shared/types'
import type { Settings } from '../../src/main/settings'

const baseSettings: Settings = {
  theme: 'cinematico',
  uid: {},
  owned: {},
  disabledProviders: [],
  lastGame: 'hsr',
  music: { enabled: false, volume: 50, dir: '', source: {} }
}
const ch = (id: string, name: string): Character => ({ id, game: 'hsr', name, rarity: 5, icon: 'https://x.test/i.png', art: 'https://x.test/a.png' })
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
}

async function mount(o: Opts = {}) {
  vi.resetModules()
  const settings = { ...baseSettings, ...o.settings }
  const hub = {
    getSettings: vi.fn(async () => settings),
    setSettings: vi.fn(async (p: Partial<Settings>) => ({ ...settings, ...p })),
    refreshAll: vi.fn(async () => {}),
    getSources: vi.fn(async () => o.snapshot ?? [{ state: src({}), data: chars }]),
    onSource: vi.fn(() => () => {}),
    getImageProgress: vi.fn(async () => o.progress ?? null),
    onImages: vi.fn(() => () => {}),
    getBuild: vi.fn(async () => ({ state: src({ kind: 'build' }), data: null })),
    linkAccount: vi.fn(o.linkAccount ?? (async () => ({ state: src({ providerId: 'hsr.account', kind: 'account', label: 'Mihomo' }), data: null }))),
    openExternal: vi.fn(async () => {}),
    clearCache: vi.fn(async () => {}),
    listTracks: vi.fn(async () => []),
    getMusicDir: vi.fn(async () => 'C:\\Music\\GachaHub'),
    chooseMusicDir: vi.fn(async () => ({ ...settings, music: { ...settings.music, dir: 'D:\\OST' } })),
    openMusicDir: vi.fn(async () => {})
  }
  vi.stubGlobal('hub', hub)
  window.hub = hub as unknown as typeof window.hub
  const { default: App } = await import('../../src/renderer/src/App')
  render(o.strict ? <StrictMode><App /></StrictMode> : <App />)
  await screen.findByRole('navigation', { name: 'Games' })
  return hub
}

beforeEach(() => {
  document.documentElement.removeAttribute('data-theme')
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('shell', () => {
  it('changing theme in Settings sets data-theme and persists it', async () => {
    const hub = await mount()
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(await screen.findByRole('radio', { name: 'Tactical' }))
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('tattico'))
    expect(hub.setSettings).toHaveBeenCalledWith({ theme: 'tattico' })
  })

  it('the theme picker is one radio group with a swatch in the colours of each theme', async () => {
    await mount({ settings: { theme: 'collezione' } })
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    const radios = within(await screen.findByRole('radiogroup', { name: 'Theme' })).getAllByRole<HTMLInputElement>('radio')
    expect(radios.filter((r) => r.checked).map((r) => r.value)).toEqual(['collezione'])
    expect(new Set(radios.map((r) => r.name)).size).toBe(1)
    for (const r of radios) {
      const swatch = r.closest('label')!.querySelector<HTMLElement>('.theme-swatch')!
      expect(swatch.dataset.theme).toBe(r.value)
      expect(swatch.getAttribute('aria-hidden')).toBe('true')
    }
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

  it('saved source shows "is not responding" and the date', async () => {
    await mount({ snapshot: [{ state: src({ state: 'saved', error: 'timeout' }), data: chars }] })
    const el = await screen.findByText(/is not responding/)
    expect(el.textContent).toContain('Copy from')
    expect(el.textContent).toContain('10/12/2026')
    expect(el.textContent).toContain('StarRailRes')
  })

  it('error source shows "unavailable"', async () => {
    await mount({ snapshot: [{ state: src({ state: 'error', fetchedAt: undefined, error: 'x' }), data: null }] })
    expect(await screen.findByText('StarRailRes unavailable')).toBeTruthy()
  })

  it('fresh source shows "Updated at HH:MM"', async () => {
    await mount()
    expect(await screen.findByText(/^Updated at \d{2}:\d{2}$/)).toBeTruthy()
  })

  it('unimplemented game shows "Coming soon"', async () => {
    await mount()
    fireEvent.click(screen.getByRole('button', { name: /Endfield/ }))
    expect(await screen.findByText('Coming soon')).toBeTruthy()
  })

  it('shows image progress in sidebar only while running', async () => {
    await mount({ progress: { done: 3, total: 10 } })
    expect(await screen.findByText('Images: 3/10')).toBeTruthy()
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
    modes: [{ mode: 'Overall', tiers: ['S'], entries: [{ characterId: null, sourceName: 'Alpha', tier: 'S' }] }],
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
    await mount({ snapshot: [{ state: src({}), data: chars }, snap(tier({}), 'hsr.tier.game8', 'Game8')] })
    fireEvent.click(screen.getByRole('button', { name: 'Tier list' }))
    const group = await screen.findByRole('region', { name: 'Not rated yet' })
    expect(within(group).getByText('Beta')).toBeTruthy()
  })
})

describe('settings', () => {
  it('toggles a provider via disabledProviders', async () => {
    const hub = await mount()
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(await screen.findByRole('checkbox', { name: /StarRailRes/ }))
    await waitFor(() => expect(hub.setSettings).toHaveBeenCalledWith({ disabledProviders: ['hsr.characters'] }))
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

describe('music in the shell', () => {
  it('the player stays the same through tabs, settings and themes', async () => {
    const hub = await mount({ settings: { music: { enabled: true, volume: 50, dir: '', source: {} } } })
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
  const account = { state: src({ providerId: 'hsr.account', kind: 'account', label: 'Mihomo' }), data: { game: 'hsr', uid: '800000000', nickname: 'N', level: 1, characters: [{ id: '1' }] } }
  const snapshot = [{ state: src({}), data: chars }, account]

  it('showcase marks owned when enabled', async () => {
    await mount({ snapshot, settings: { uid: { hsr: '800000000' } } })
    expect(await screen.findByRole('button', { name: 'Alpha' })).toBeTruthy()
  })

  it('disabled hsr.account: no owned from showcase, no auto-link', async () => {
    const hub = await mount({ snapshot, settings: { uid: { hsr: '800000000' }, disabledProviders: ['hsr.account'] } })
    await screen.findByRole('button', { name: 'Alpha, not owned' })
    await new Promise((r) => setTimeout(r, 10))
    expect(screen.queryByRole('button', { name: 'Alpha' })).toBeNull()
    expect(hub.linkAccount).not.toHaveBeenCalled()
  })

  it('auto-link runs once under StrictMode', async () => {
    const hub = await mount({ strict: true, snapshot: [{ state: src({}), data: chars }], settings: { uid: { hsr: '800000000' } } })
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
    fireEvent.click(await screen.findByRole('checkbox', { name: /Game8$/ }))
    expect(await screen.findByText(/it applies at the next update/)).toBeTruthy()
    expect(hub.refreshAll).toHaveBeenCalled()
  })

  it('calls refreshAll only after setSettings resolved', async () => {
    const hub = await mount({ settings: { disabledProviders: ['hsr.tier.game8'] } })
    let release: (v: Settings) => void = () => {}
    hub.setSettings.mockImplementationOnce(() => new Promise<Settings>((r) => (release = r)))
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(await screen.findByRole('checkbox', { name: /Game8$/ }))
    await new Promise((r) => setTimeout(r, 20))
    expect(hub.refreshAll).not.toHaveBeenCalled()
    release({ ...baseSettings, disabledProviders: [] })
    await waitFor(() => expect(hub.refreshAll).toHaveBeenCalled())
  })
})
