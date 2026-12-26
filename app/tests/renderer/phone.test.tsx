// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { Settings } from '../../src/main/settings'
import type { SourceState } from '../../src/shared/types'

const settings: Settings = {
  theme: 'cinematico',
  followGame: false,
  light: false,
  motion: false,
  pageEffect: 'always',
  pageFade: true,
  listMotion: true,
  intro: false,
  introVoice: false,
  uid: {},
  owned: {},
  disabledProviders: [],
  lastGame: 'hsr',
  games: [],
  music: { enabled: false, volume: 50, dir: '', source: {}, customPlaylists: {} }
}
const state: SourceState = {
  providerId: 'hsr.characters',
  kind: 'characters',
  label: 'StarRailRes',
  state: 'fresh',
  fetchedAt: '2026-12-10T10:30:00.000Z'
}
const hero = {
  id: '1',
  game: 'hsr',
  name: 'Alpha',
  rarity: 5,
  icon: 'https://x.test/i.png',
  art: 'https://x.test/a.png'
}
const answer = async (): Promise<unknown> => ({ state, data: null })

let hub: Record<string, ReturnType<typeof vi.fn>>
beforeEach(() => {
  vi.resetModules()
  vi.stubGlobal('innerWidth', 412)
  const known: Record<string, ReturnType<typeof vi.fn>> = {
    getSettings: vi.fn(async () => settings),
    setSettings: vi.fn(async (p: object) => ({ ...settings, ...p })),
    getSources: vi.fn(async () => [{ state, data: [hero] }]),
    listTracks: vi.fn(async () => []),
    getSavedBuild: vi.fn(async () => null),
    checkVideo: vi.fn(async () => ({ facts: null })),
    getBuild: vi.fn(answer),
    getCosts: vi.fn(answer)
  }
  // what is not about this test does nothing
  hub = new Proxy(known, {
    get: (all, name: string) =>
      (all[name] ??= name.startsWith('on') ? vi.fn(() => () => {}) : vi.fn(async () => null))
  })
  vi.stubGlobal('hub', hub)
  window.phone = { keepPlaying: vi.fn(), back: () => false, pause: () => {} }
})
afterEach(() => {
  cleanup()
  delete window.phone
  vi.unstubAllGlobals()
})

const mount = async (): Promise<void> => {
  const { default: App } = await import('../../src/renderer/src/App')
  render(<App />)
  await screen.findByRole('navigation', { name: 'Games', hidden: true })
}
const back = (): boolean => {
  let done = false
  act(() => void (done = window.phone!.back()))
  return done
}
const menu = (): Element | null => document.querySelector('.shell-side[data-open]')

describe('the pages on a phone', () => {
  it('have the games in a menu, which closes when one is picked', async () => {
    await mount()
    const bar = document.querySelector('.top-bar')!
    expect(bar.textContent).toBe('Honkai Star Rail')
    expect(menu()).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }))
    expect(menu()).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Zenless Zone Zero' }))
    await waitFor(() => expect(bar.textContent).toBe('Zenless Zone Zero'))
    expect(menu()).toBeNull()
  })
  it('the button of the phone goes back one step at a time, then leaves the app', async () => {
    await mount()
    fireEvent.click(await screen.findByRole('button', { name: /Alpha/ }))
    await screen.findByRole('button', { name: 'Back' })
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }))
    expect(back()).toBe(true)
    expect(menu()).toBeNull()
    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeNull()
    expect(back()).toBe(true)
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Back' })).toBeNull())
    expect(back()).toBe(false)
  })
  it('have the player only below, and a wide window has no bar', async () => {
    await mount()
    expect(document.querySelectorAll('.player')).toHaveLength(1)
    expect(document.querySelector('.shell-side .player')).toBeNull()
    cleanup()
    vi.stubGlobal('innerWidth', 1200)
    await mount()
    expect(document.querySelector('.top-bar')).toBeNull()
  })
})

it('a page still empty says that its data is coming', async () => {
  hub.getSources = vi.fn(async () => [])
  hub.getRefreshing = vi.fn(async () => true)
  await mount()
  await screen.findByText('Downloading…')
})

describe('the data for another device', () => {
  const show = async (): Promise<void> => {
    const { ShareSettings } = await import('../../src/renderer/src/components/ShareSettings')
    render(<ShareSettings />)
  }
  it.each([
    [true, 'Saved.'],
    [false, null]
  ])('saved %s: says %s', async (done, said) => {
    hub.exportData = vi.fn(async () => done)
    await show()
    await act(async () => void fireEvent.click(screen.getByText('Save to a file')))
    expect(screen.queryByRole('status')?.textContent ?? null).toBe(said)
  })
  it('opened: the app has the settings of the file', async () => {
    hub.importData = vi.fn(async () => ({ ...settings, theme: 'jade' }))
    await show()
    await act(async () => void fireEvent.click(screen.getByText('Open a file')))
    expect(screen.getByRole('status').textContent).toMatch(/^Done/)
  })
  it('another kind of file: says that nothing has changed', async () => {
    hub.importData = vi.fn(async () => Promise.reject(new Error('x')))
    await show()
    await act(async () => void fireEvent.click(screen.getByText('Open a file')))
    expect(screen.getByRole('alert').textContent).toContain('Nothing has been changed')
  })
})
