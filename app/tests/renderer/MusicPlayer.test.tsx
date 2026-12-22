// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { GameId } from '../../src/shared/types'
import type { LocalTrack } from '../../src/shared/music'
import type { MusicSettings, Settings, SettingsPatch } from '../../src/main/settings'
import { MusicPlayer, PlayerSlot, PlayerVideo } from '../../src/renderer/src/components/MusicPlayer'
import { THEMES } from '../../src/renderer/src/themes'

const YT = 'https://www.youtube-nocookie.com'
const track = (title: string): LocalTrack => ({ title, url: `music://track?path=${title}.mp3` })
const defaults: MusicSettings = { enabled: false, volume: 50, dir: '', source: {} }

let files: Partial<Record<GameId, LocalTrack[]>>
let play: ReturnType<typeof vi.fn>
let pause: ReturnType<typeof vi.fn>
let saved: SettingsPatch['music'][]
let controls: {
  setGame: (g: GameId) => void
  setTheme: (t: Settings['theme']) => void
  settings: () => MusicSettings
}

function Host({
  music,
  theme
}: {
  music: Partial<MusicSettings>
  theme: Settings['theme']
}): React.JSX.Element {
  const [game, setGame] = useState<GameId>('hsr')
  const [look, setTheme] = useState(theme)
  const [settings, setSettings] = useState({ ...defaults, ...music })
  controls = { setGame, setTheme, settings: () => settings }
  return (
    <MusicPlayer
      game={game}
      settings={settings}
      theme={look}
      onSave={(m) => {
        saved.push(m)
        setSettings((s) => ({ ...s, ...m, source: { ...s.source, ...m.source } }))
      }}
    >
      <PlayerVideo />
      {(['top', 'sidebar', 'bottom'] as const).map((s) => (
        <PlayerSlot key={s} slot={s} />
      ))}
    </MusicPlayer>
  )
}

async function mount(
  music: Partial<MusicSettings> = {},
  theme: Settings['theme'] = 'cinematico'
): Promise<void> {
  render(<Host music={music} theme={theme} />)
  await act(async () => {})
}
const audio = (): HTMLAudioElement | null => document.querySelector('audio')
const frame = (): HTMLIFrameElement | null => document.querySelector('iframe')
const button = (name: string | RegExp): HTMLButtonElement =>
  screen.getByRole<HTMLButtonElement>('button', { name })
const click = async (name: string | RegExp): Promise<void> => {
  await act(async () => void fireEvent.click(button(name)))
}
const go = async (g: GameId): Promise<void> => act(async () => controls.setGame(g))
const slider = (name: string): HTMLInputElement =>
  screen.getByRole<HTMLInputElement>('slider', { name })

/** commands sent to the player */
let sent: { func: string; args: unknown[] }[]
const listenTo = (): void => {
  vi.spyOn(frame()!.contentWindow!, 'postMessage').mockImplementation(((
    data: string,
    origin: string
  ) => {
    expect(origin).toBe(YT)
    const m = JSON.parse(data)
    if (m.event === 'command') sent.push({ func: m.func, args: m.args })
  }) as never)
}
const say = (event: string, info?: unknown, over: Partial<MessageEventInit> = {}): void =>
  act(() => {
    window.dispatchEvent(
      new MessageEvent('message', {
        data: JSON.stringify({ event, info }),
        origin: YT,
        source: frame()?.contentWindow ?? null,
        ...over
      })
    )
  })
const funcs = (): string[] => sent.map((s) => s.func)
const startYoutube = async (count = 3): Promise<void> => {
  await click('Play')
  listenTo()
  say('onReady')
  say('infoDelivery', {
    playlist: Array.from({ length: count }, (_, i) => `v${i}`),
    playlistIndex: 0
  })
}

beforeEach(() => {
  files = { hsr: [track('a'), track('b')] }
  saved = []
  sent = []
  play = vi.fn(async () => {})
  pause = vi.fn()
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(play as never)
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(pause as never)
  window.hub = {
    listTracks: vi.fn(async (g: GameId) => files[g] ?? [])
  } as unknown as typeof window.hub
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('source', () => {
  it('uses local tracks when there are some', async () => {
    await mount()
    expect(audio()!.getAttribute('src')).toBe(track('a').url)
    expect(frame()).toBeNull()
    expect(button('Local').getAttribute('aria-pressed')).toBe('true')
  })

  it('uses the official playlist without local tracks, and loads it only after play', async () => {
    files = {}
    await mount()
    expect(audio()).toBeNull()
    expect(frame()).toBeNull()
    expect(button('YouTube').getAttribute('aria-pressed')).toBe('true')
    await click('Play')
    const src = new URL(frame()!.src)
    expect(src.origin).toBe(YT)
    expect(src.searchParams.get('list')).toBe('OLAK5uy_ku3XcS939EWBgoDlfVHxHNH9w_mxzUQJk')
  })

  it('says so when neither exists', async () => {
    await mount()
    await go('sp')
    expect(screen.getByText('No music for this game')).toBeTruthy()
    expect(button('Play').disabled).toBe(true)
  })

  it('switching saves the choice for this game only', async () => {
    await mount()
    await click('YouTube')
    expect(saved).toEqual([{ source: { hsr: 'youtube' } }])
    expect(audio()).toBeNull()
    expect(frame()).toBeNull() // not playing yet
    await click('Local')
    expect(controls.settings().source).toEqual({ hsr: 'local' })
    expect(audio()).not.toBeNull()
  })

  it('switching while playing goes on with the new source', async () => {
    await mount({ enabled: true })
    await click('YouTube')
    expect(frame()).not.toBeNull()
    await click('Local')
    expect(frame()).toBeNull()
    expect(play).toHaveBeenCalled()
    expect(controls.settings().enabled).toBe(true)
  })

  it('an unavailable source is disabled with its reason', async () => {
    files = {}
    await mount()
    expect(button('Local').disabled).toBe(true)
    expect(screen.getByText('No files in this folder')).toBeTruthy()
    await go('sp')
    expect(button('YouTube').disabled).toBe(true)
    expect(screen.getByText(/No official playlist/)).toBeTruthy()
  })

  it('a saved choice that is gone falls back and stays saved', async () => {
    files = {}
    await mount({ source: { hsr: 'local' } })
    expect(button('YouTube').getAttribute('aria-pressed')).toBe('true')
    await click('Play')
    expect(controls.settings().source).toEqual({ hsr: 'local' })
    // the files are back when the window gets the focus again
    files = { hsr: [track('new')] }
    await act(async () => void window.dispatchEvent(new Event('focus')))
    expect(audio()!.getAttribute('src')).toBe(track('new').url)
  })

  it('the playlist can be picked', async () => {
    files = {}
    await mount()
    await click('Play')
    fireEvent.change(screen.getByRole('combobox', { name: 'Playlist' }), { target: { value: '1' } })
    expect(frame()!.src).toContain('OLAK5uy_nPF2FpaMEapFJBLBMaczQ3E2-PViuanTE')
    expect(saved).toEqual([{ enabled: true }])
  })

  it('no playlist select with a single playlist or with local files', async () => {
    await mount()
    expect(screen.queryByRole('combobox')).toBeNull()
    files = {}
    await go('ef')
    expect(screen.queryByRole('combobox')).toBeNull()
  })

  it('changing game changes the source', async () => {
    await mount({ enabled: true })
    await go('zzz')
    expect(audio()).toBeNull()
    expect(frame()!.src).toContain('OLAK5uy_m0lh32FFv3LutUDBB6cl61E_djbq0j8Zo')
  })

  it('changing theme keeps the same player elements', async () => {
    files = {}
    await mount()
    await click('Play')
    const before = frame()
    await act(async () => controls.setTheme('tattico'))
    expect(frame()).toBe(before)
  })
})

describe('local playback', () => {
  it('stays silent at startup unless it was on', async () => {
    await mount()
    expect(play).not.toHaveBeenCalled()
    cleanup()
    await mount({ enabled: true })
    expect(play).toHaveBeenCalled()
  })

  it('play and pause are saved', async () => {
    await mount()
    await click('Play')
    expect(play).toHaveBeenCalled()
    await click('Pause')
    expect(pause).toHaveBeenCalled()
    expect(saved).toEqual([{ enabled: true }, { enabled: false }])
  })

  it('next, previous and the end of a track move in a circle', async () => {
    await mount()
    await click('Next track')
    expect(audio()!.getAttribute('src')).toBe(track('b').url)
    await act(async () => void fireEvent.ended(audio()!))
    expect(audio()!.getAttribute('src')).toBe(track('a').url)
    await click('Previous track')
    expect(audio()!.getAttribute('src')).toBe(track('b').url)
  })

  it('seeks', async () => {
    await mount()
    Object.defineProperty(audio()!, 'duration', { value: 100, configurable: true })
    fireEvent.durationChange(audio()!)
    fireEvent.change(slider('Seek'), { target: { value: '40' } })
    expect(audio()!.currentTime).toBe(40)
    expect(slider('Seek').getAttribute('aria-valuetext')).toBe('0:40 of 1:40')
  })

  it('volume applies at once and is saved once, after a pause', async () => {
    vi.useFakeTimers()
    await mount()
    for (const v of ['40', '30', '20']) fireEvent.change(slider('Volume'), { target: { value: v } })
    expect(audio()!.volume).toBeCloseTo(0.2)
    expect(saved).toEqual([])
    act(() => void vi.advanceTimersByTime(1000))
    expect(saved).toEqual([{ volume: 20 }])
  })

  it('unreadable files are skipped, once each', async () => {
    await mount({ enabled: true })
    await act(async () => void fireEvent.error(audio()!))
    expect(audio()!.getAttribute('src')).toBe(track('b').url)
    await act(async () => void fireEvent.error(audio()!))
    expect(screen.getByText('These files cannot be played')).toBeTruthy()
    expect(button('Play')).toBeTruthy()
  })

  it('goes on when collapsed', async () => {
    await mount({ enabled: true })
    await click('Collapse player')
    expect(pause).not.toHaveBeenCalled()
    expect(button('Pause')).toBeTruthy()
    expect(document.activeElement).toBe(button('Expand player'))
    await click('Expand player')
    expect(document.activeElement).toBe(button('Collapse player'))
  })
})

describe('YouTube playback', () => {
  beforeEach(() => {
    files = {}
  })

  it('resumes at startup when it was on', async () => {
    await mount({ enabled: true })
    expect(frame()).not.toBeNull()
  })

  it('sets the volume, then plays, when the player is ready', async () => {
    await mount({ volume: 30 })
    await startYoutube()
    expect(sent).toContainEqual({ func: 'setVolume', args: [30] })
    expect(funcs().indexOf('setVolume')).toBeLessThan(funcs().indexOf('playVideo'))
  })

  it('shows what is playing and drives the player', async () => {
    await mount()
    await startYoutube()
    say('infoDelivery', {
      currentTime: 65.4,
      duration: 200,
      videoData: { title: 'Wildfire', author: 'x' }
    })
    expect(screen.getByText('Wildfire')).toBeTruthy()
    expect(slider('Seek').value).toBe('65')
    sent = []
    fireEvent.change(slider('Seek'), { target: { value: '90' } })
    await click('Next track')
    await click('Previous track')
    await click('Pause')
    expect(sent).toEqual([
      { func: 'seekTo', args: [90, true] },
      { func: 'nextVideo', args: [] },
      { func: 'previousVideo', args: [] },
      { func: 'pauseVideo', args: [] }
    ])
  })

  it('ignores messages from another origin or another window', async () => {
    await mount()
    await startYoutube()
    const info = { videoData: { title: 'Fake' } }
    say('infoDelivery', info, { origin: 'https://evil.test' })
    say('infoDelivery', info, { source: window })
    say('infoDelivery', info, { data: '{broken' })
    expect(screen.queryByText('Fake')).toBeNull()
  })

  it("follows play and pause pressed in YouTube's own controls", async () => {
    await mount()
    await startYoutube()
    vi.useFakeTimers()
    say('onStateChange', 1)
    say('onStateChange', 2)
    act(() => void vi.advanceTimersByTime(1000))
    expect(button('Play')).toBeTruthy()
    expect(controls.settings().enabled).toBe(false)
    say('onStateChange', 1)
    expect(button('Pause')).toBeTruthy()
  })

  it('the short pause YouTube reports between two videos is not a pause', async () => {
    await mount()
    await startYoutube()
    vi.useFakeTimers()
    say('onStateChange', 1)
    sent = []
    for (const state of [2, -1, 3, -1]) say('onStateChange', state)
    act(() => void vi.advanceTimersByTime(1000))
    expect(button('Pause')).toBeTruthy()
    expect(funcs()).not.toContain('pauseVideo')
    expect(controls.settings().enabled).toBe(true)
  })

  it('collapsing pauses it and hides the video; play expands again', async () => {
    await mount()
    await startYoutube()
    say('onStateChange', 1)
    sent = []
    await click('Collapse player')
    expect(funcs()).toContain('pauseVideo')
    expect(frame()!.closest('[hidden]')).not.toBeNull()
    await click('Play')
    expect(funcs()).toContain('playVideo')
    expect(frame()!.closest('[hidden]')).toBeNull()
  })

  it('never plays while collapsed, also after changing game', async () => {
    files = { hsr: [track('a')] }
    await mount({ enabled: true })
    await click('Collapse player')
    await go('zzz')
    expect(frame()).toBeNull()
    expect(button('Play')).toBeTruthy()
  })

  it('skips an unplayable video', async () => {
    await mount()
    await startYoutube()
    sent = []
    say('onError', 150)
    expect(sent).toEqual([{ func: 'playVideoAt', args: [1] }])
    say('onStateChange', 1)
    expect(frame()).not.toBeNull()
  })

  it.each([
    [3, 2],
    [50, 9]
  ])('a blocked playlist of %i videos ends after %i skips', async (count, skips) => {
    await mount()
    await startYoutube(count)
    sent = []
    for (let i = 0; i < 60 && frame(); i++) say('onError', 150)
    expect(funcs().filter((f) => f === 'playVideoAt')).toHaveLength(skips)
    expect(screen.getByText('YouTube does not allow this playlist here')).toBeTruthy()
    expect(frame()).toBeNull()
    await click('Play') // an explicit retry
    expect(frame()).not.toBeNull()
  })

  it('a refused app identity is not skipped', async () => {
    await mount()
    await startYoutube()
    sent = []
    say('onError', 153)
    expect(funcs()).not.toContain('playVideoAt')
    expect(screen.getByText(/YouTube did not accept the player/)).toBeTruthy()
  })

  it('after the last video it starts over', async () => {
    await mount()
    await startYoutube(2)
    say('infoDelivery', { playlistIndex: 1 })
    sent = []
    say('onStateChange', 0)
    expect(sent).toEqual([{ func: 'playVideoAt', args: [0] }])
  })

  it('offline: a message and no frame', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    await mount()
    await click('Play')
    expect(screen.getByText(/You are offline/)).toBeTruthy()
    expect(frame()).toBeNull()
  })

  it('a player that never answers ends in a message', async () => {
    vi.useFakeTimers()
    await mount()
    await click('Play')
    await act(async () => void vi.advanceTimersByTime(30000))
    expect(screen.getByText(/YouTube is not responding/)).toBeTruthy()
    expect(frame()).toBeNull()
  })
})

describe.each(Object.keys(THEMES) as Settings['theme'][])('%s skin', (theme) => {
  it('has every control, labelled', async () => {
    await mount({}, theme)
    const player = within(screen.getByRole('region', { name: 'Music player' }))
    for (const name of [
      'Previous track',
      'Play',
      'Next track',
      'Local',
      'YouTube',
      'Collapse player'
    ])
      expect(player.getByRole('button', { name })).toBeTruthy()
    for (const name of ['Seek', 'Volume']) expect(player.getByRole('slider', { name })).toBeTruthy()
    expect(player.getByText('a')).toBeTruthy()
    await click('YouTube')
    expect(player.getByRole('combobox', { name: 'Playlist' })).toBeTruthy()
  })
})
