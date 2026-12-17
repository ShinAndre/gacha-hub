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
  lastGame: 'hsr'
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
    clearCache: vi.fn(async () => {})
  }
  vi.stubGlobal('hub', hub)
  window.hub = hub as unknown as typeof window.hub
  const { default: App } = await import('../../src/renderer/src/App')
  render(o.strict ? <StrictMode><App /></StrictMode> : <App />)
  await screen.findByRole('navigation', { name: 'Giochi' })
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
  it('changing theme in Impostazioni sets data-theme and persists it', async () => {
    const hub = await mount()
    fireEvent.click(screen.getByRole('button', { name: 'Impostazioni' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Tattico' }))
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe('tattico'))
    expect(hub.setSettings).toHaveBeenCalledWith({ theme: 'tattico' })
  })

  it('applies the saved theme at startup', async () => {
    await mount({ settings: { theme: 'collezione' } })
    expect(document.documentElement.dataset.theme).toBe('collezione')
  })

  it('saved source shows "non risponde" and the date', async () => {
    await mount({ snapshot: [{ state: src({ state: 'saved', error: 'timeout' }), data: chars }] })
    const el = await screen.findByText(/non risponde/)
    expect(el.textContent).toContain('Copia del')
    expect(el.textContent).toContain('10/12/2026')
    expect(el.textContent).toContain('StarRailRes')
  })

  it('error source shows "non disponibile"', async () => {
    await mount({ snapshot: [{ state: src({ state: 'error', fetchedAt: undefined, error: 'x' }), data: null }] })
    expect(await screen.findByText('StarRailRes non disponibile')).toBeTruthy()
  })

  it('fresh source shows "Aggiornato alle HH:MM"', async () => {
    await mount()
    expect(await screen.findByText(/^Aggiornato alle \d{2}:\d{2}$/)).toBeTruthy()
  })

  it('unimplemented game shows "In arrivo"', async () => {
    await mount()
    fireEvent.click(screen.getByRole('button', { name: /Endfield/ }))
    expect(await screen.findByText('In arrivo')).toBeTruthy()
  })

  it('shows image progress in sidebar only while running', async () => {
    await mount({ progress: { done: 3, total: 10 } })
    expect(await screen.findByText('Immagini: 3/10')).toBeTruthy()
    cleanup()
    await mount({ progress: { done: 10, total: 10 } })
    await new Promise((r) => setTimeout(r, 10))
    expect(screen.queryByText(/Immagini:/)).toBeNull()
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
    fireEvent.click(await screen.findByRole('button', { name: 'Apri su Prydwen' }))
    expect(hub.openExternal).toHaveBeenCalledWith('https://www.prydwen.gg/star-rail/tier-list')
  })

  it('shows source date and stale warning for old sources', async () => {
    const old = tier({ sourceUpdated: '2020-01-01T00:00:00.000Z' })
    await mount({
      snapshot: [{ state: src({}), data: chars }, snap(old, 'hsr.tier.game8', 'Game8')]
    })
    fireEvent.click(screen.getByRole('button', { name: 'Tier list' }))
    expect(await screen.findByText(/Fonte aggiornata il 01\/01\/2020/)).toBeTruthy()
    expect(screen.getByText('Possibile dato superato')).toBeTruthy()
  })

  it('no stale warning for a recent source', async () => {
    const recent = tier({ sourceUpdated: new Date().toISOString() })
    await mount({
      snapshot: [{ state: src({}), data: chars }, snap(recent, 'hsr.tier.game8', 'Game8')]
    })
    fireEvent.click(screen.getByRole('button', { name: 'Tier list' }))
    await screen.findByText(/Fonte aggiornata il/)
    expect(screen.queryByText('Possibile dato superato')).toBeNull()
  })

  it('lists unrated characters', async () => {
    await mount({ snapshot: [{ state: src({}), data: chars }, snap(tier({}), 'hsr.tier.game8', 'Game8')] })
    fireEvent.click(screen.getByRole('button', { name: 'Tier list' }))
    const group = await screen.findByRole('region', { name: 'Non ancora valutati' })
    expect(within(group).getByText('Beta')).toBeTruthy()
  })
})

describe('settings', () => {
  it('toggles a provider via disabledProviders', async () => {
    const hub = await mount()
    fireEvent.click(screen.getByRole('button', { name: 'Impostazioni' }))
    fireEvent.click(await screen.findByRole('checkbox', { name: /StarRailRes/ }))
    await waitFor(() => expect(hub.setSettings).toHaveBeenCalledWith({ disabledProviders: ['hsr.characters'] }))
  })

  it('Svuota cache asks for confirmation', async () => {
    const hub = await mount()
    fireEvent.click(screen.getByRole('button', { name: 'Impostazioni' }))
    const confirm = vi.fn(() => false)
    vi.stubGlobal('confirm', confirm)
    fireEvent.click(await screen.findByRole('button', { name: 'Svuota cache' }))
    expect(confirm).toHaveBeenCalled()
    expect(hub.clearCache).not.toHaveBeenCalled()
    confirm.mockReturnValue(true)
    fireEvent.click(screen.getByRole('button', { name: 'Svuota cache' }))
    await waitFor(() => expect(hub.clearCache).toHaveBeenCalled())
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
    await screen.findByRole('button', { name: 'Alpha, non posseduto' })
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
    fireEvent.click(screen.getByRole('button', { name: 'Impostazioni' }))
    expect(await screen.findByRole('checkbox', { name: /Mihomo/ })).toBeTruthy()
  })
})

describe('re-enabling a source', () => {
  it('shows the hint and triggers refreshAll', async () => {
    const hub = await mount({ settings: { disabledProviders: ['hsr.tier.game8'] } })
    fireEvent.click(screen.getByRole('button', { name: 'Impostazioni' }))
    fireEvent.click(await screen.findByRole('checkbox', { name: /Game8$/ }))
    expect(await screen.findByText(/si applica al prossimo aggiornamento/)).toBeTruthy()
    expect(hub.refreshAll).toHaveBeenCalled()
  })

  it('calls refreshAll only after setSettings resolved', async () => {
    const hub = await mount({ settings: { disabledProviders: ['hsr.tier.game8'] } })
    let release: (v: Settings) => void = () => {}
    hub.setSettings.mockImplementationOnce(() => new Promise<Settings>((r) => (release = r)))
    fireEvent.click(screen.getByRole('button', { name: 'Impostazioni' }))
    fireEvent.click(await screen.findByRole('checkbox', { name: /Game8$/ }))
    await new Promise((r) => setTimeout(r, 20))
    expect(hub.refreshAll).not.toHaveBeenCalled()
    release({ ...baseSettings, disabledProviders: [] })
    await waitFor(() => expect(hub.refreshAll).toHaveBeenCalled())
  })
})
