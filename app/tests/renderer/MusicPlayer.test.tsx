// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useEffect, useState } from 'react'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { useSilence } from '../../src/renderer/src/components/musicContext'
import type { GameId } from '../../src/shared/types'
import type { LocalTrack, VideoFacts } from '../../src/shared/music'
import type { MusicSettings, Settings, SettingsPatch } from '../../src/main/settings'
import { MusicPlayer, PlayerSlot, PlayerVideo } from '../../src/renderer/src/components/MusicPlayer'
import { THEMES } from '../../src/renderer/src/themes'

const YT = 'https://www.youtube-nocookie.com'
const track = (title: string): LocalTrack => ({ title, url: `music://track?path=${title}.mp3` })
const defaults: MusicSettings = {
  enabled: false,
  volume: 50,
  dir: '',
  source: {},
  customPlaylists: {}
}

let files: Partial<Record<GameId, LocalTrack[]>>
/** answers of main about single videos; the others are official music */
let facts: Record<string, VideoFacts | null>
const OFFICIAL: VideoFacts = {
  author: 'HOYO-MiX - Topic',
  authorUrl: 'https://www.youtube.com/channel/UCJ4yjqc1XuGgiE35NsSSkYA',
  short: false
}
const SHORT: VideoFacts = { ...OFFICIAL, short: true }
let play: ReturnType<typeof vi.fn>
let pause: ReturnType<typeof vi.fn>
let saved: SettingsPatch['music'][]
let controls: {
  setGame: (g: GameId) => void
  setTheme: (t: Settings['theme']) => void
  settings: () => MusicSettings
  /** what Settings does: the change arrives from outside the player */
  save: (m: Partial<MusicSettings>) => void
}

/** something else in the app that is heard */
function Other(): React.JSX.Element {
  const [on, setOn] = useState(false)
  useSilence(on)
  return (
    <button type="button" onClick={() => setOn(!on)}>
      other sound
    </button>
  )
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
  useEffect(() => {
    controls = {
      setGame,
      setTheme,
      settings: () => settings,
      save: (m) => setSettings((s) => ({ ...s, ...m }))
    }
  }, [settings])
  return (
    <MusicPlayer
      game={game}
      settings={settings}
      theme={look}
      onSave={(m) => {
        saved.push(m)
        setSettings((s) => ({
          ...s,
          ...m,
          source: { ...s.source, ...m.source },
          customPlaylists: { ...s.customPlaylists, ...m.customPlaylists }
        }))
      }}
    >
      <PlayerVideo />
      <Other />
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
  await act(async () => {})
}

beforeEach(() => {
  files = { hsr: [track('a'), track('b')] }
  saved = []
  sent = []
  facts = {}
  play = vi.fn(async () => {})
  pause = vi.fn()
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(play as never)
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(pause as never)
  window.hub = {
    listTracks: vi.fn(async (g: GameId) => files[g] ?? []),
    checkVideo: vi.fn(async (id: string) => ({ facts: id in facts ? facts[id] : OFFICIAL }))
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
    expect(screen.getByText('No local files for this game')).toBeTruthy()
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

  it('a character of the game walks on the bar, where the music is', async () => {
    await mount()
    const place = (): HTMLElement => document.querySelector<HTMLElement>('.chibi-place')!
    const chibi = (): Element => place().querySelector('.chibi')!
    expect(chibi().getAttribute('data-character-name')).toBe('March 7th')
    expect(chibi().getAttribute('aria-hidden')).toBe('true')
    expect(chibi().getAttribute('data-walking')).toBe('false')
    Object.defineProperty(audio()!, 'duration', { value: 100, configurable: true })
    fireEvent.durationChange(audio()!)
    // put there by the person: at once, without a walk across the bar
    fireEvent.change(slider('Seek'), { target: { value: '40' } })
    expect(place().style.getPropertyValue('--at')).toBe('0.4')
    expect(place().dataset.smooth).toBe('false')
    await act(async () => {
      audio()!.currentTime = 41
      fireEvent.timeUpdate(audio()!)
    })
    await click('Play')
    expect(place().style.getPropertyValue('--at')).toBe('0.41')
    expect(place().dataset.smooth).toBe('true')
    expect(chibi().getAttribute('data-walking')).toBe('true')
    await act(async () => controls.setGame('zzz'))
    expect(chibi().getAttribute('data-character-name')).toBe('Ellen')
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

  it.each(Object.keys(THEMES) as Settings['theme'][])(
    '%s: collapse and expand leave the video alone and the music on',
    async (theme) => {
      await mount({}, theme)
      await startYoutube()
      say('onStateChange', 1)
      const element = frame()
      sent = []
      saved = []
      await click('Collapse player')
      expect(frame()).toBe(element)
      expect(element!.closest('[hidden]')).toBeNull()
      expect(button('Pause')).toBeTruthy()
      expect(document.activeElement).toBe(button('Expand player'))
      expect(document.querySelector('.player')!.className).toContain('player-sidebar')
      await click('Expand player')
      expect(frame()).toBe(element)
      expect(document.activeElement).toBe(button('Collapse player'))
      expect(sent).toEqual([])
      expect(saved).toEqual([])
    }
  )

  it('starts while collapsed, stays collapsed, and goes on after changing game', async () => {
    await mount()
    await click('Collapse player')
    await startYoutube()
    expect(funcs()).toContain('playVideo')
    say('onStateChange', 1)
    expect(button('Expand player')).toBeTruthy()
    await go('zzz')
    expect(frame()).not.toBeNull()
    expect(button('Expand player')).toBeTruthy()
    expect(controls.settings().enabled).toBe(true)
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

/** Audio plays `seconds` in steps of half a second, as the browser reports it. */
const playFor = async (seconds: number): Promise<void> => {
  const a = audio()!
  const from = a.currentTime
  for (let t = 0; t <= seconds; t += 0.5) {
    a.currentTime = from + t
    await act(async () => void fireEvent.timeUpdate(a))
  }
}
const src = (): string | null => audio()?.getAttribute('src') ?? null
const reread = async (): Promise<void> =>
  act(async () => void window.dispatchEvent(new Event('focus')))
const audioError = async (): Promise<void> => act(async () => void fireEvent.error(audio()!))
const setAudio = (props: Partial<Record<'paused' | 'ended' | 'error', unknown>>): void => {
  for (const [k, value] of Object.entries(props))
    Object.defineProperty(audio()!, k, { value, configurable: true })
}

describe('folder read again', () => {
  it('files added or removed before the current one do not change the song', async () => {
    await mount({ enabled: true })
    const element = audio()
    play.mockClear()
    files = { hsr: [track('0'), track('a'), track('b')] }
    await reread()
    expect(src()).toBe(track('a').url)
    await click('Next track')
    expect(src()).toBe(track('b').url)
    play.mockClear()
    files = { hsr: [track('b'), track('c')] }
    await reread()
    expect(src()).toBe(track('b').url)
    expect(audio()).toBe(element)
    expect(play).not.toHaveBeenCalled()
    expect(pause).not.toHaveBeenCalled()
    await click('Next track')
    expect(src()).toBe(track('c').url)
  })

  it('when the current file is gone, its place in the list is kept', async () => {
    files = { hsr: [track('a'), track('b'), track('c')] }
    await mount({ enabled: true })
    await click('Next track')
    files = { hsr: [track('a'), track('c')] }
    await reread()
    expect(src()).toBe(track('c').url)
    files = { hsr: [track('a')] }
    await reread()
    expect(src()).toBe(track('a').url)
  })

  const unreadable = (): void =>
    void vi.mocked(window.hub.listTracks).mockRejectedValueOnce(new Error('EBUSY'))
  const UNREADABLE = 'The music folder cannot be read'

  it('a failed read keeps the song and the list; a later good one updates it', async () => {
    await mount({ enabled: true })
    const element = audio()
    play.mockClear()
    for (let i = 0; i < 2; i++) {
      unreadable()
      await reread()
      expect(audio()).toBe(element)
      expect(src()).toBe(track('a').url)
      expect(button('Pause')).toBeTruthy()
      expect(screen.queryByText(UNREADABLE)).toBeNull()
    }
    files = { hsr: [track('a'), track('a2'), track('b')] }
    await reread()
    expect(audio()).toBe(element)
    expect(play).not.toHaveBeenCalled()
    expect(pause).not.toHaveBeenCalled()
    expect(saved).toEqual([])
    await click('Next track')
    expect(src()).toBe(track('a2').url)
  })

  it('the list of a game is also kept when coming back to it', async () => {
    await mount()
    await go('zzz')
    unreadable()
    await go('hsr')
    expect(src()).toBe(track('a').url)
  })

  it.each([undefined, 'local'] as const)(
    'first read fails, saved source %s: message, no YouTube, nothing saved, then the files',
    async (source) => {
      unreadable()
      await mount({ enabled: true, source: source ? { hsr: source } : {} })
      expect(screen.getAllByText(UNREADABLE)).toHaveLength(1)
      expect(screen.queryByText('No local files for this game')).toBeNull()
      expect(screen.queryByText('No music for this game')).toBeNull()
      expect(button('Local').disabled).toBe(true)
      const described = button('Local').getAttribute('aria-describedby')!
      expect(document.getElementById(described)!.textContent).toBe(UNREADABLE)
      expect(button('YouTube').disabled).toBe(false)
      expect(frame()).toBeNull()
      await reread()
      expect(screen.queryByText(UNREADABLE)).toBeNull()
      expect(src()).toBe(track('a').url)
      expect(saved).toEqual([])
    }
  )

  it('first read fails, then the folder turns out to be empty', async () => {
    files = {}
    unreadable()
    await mount()
    await reread()
    expect(screen.queryByText(UNREADABLE)).toBeNull()
    expect(screen.getByText('No local files for this game')).toBeTruthy()
  })

  it('YouTube, when it is the saved source, does not need the folder', async () => {
    unreadable()
    await mount({ source: { hsr: 'youtube' } })
    expect(button('YouTube').getAttribute('aria-pressed')).toBe('true')
    expect(button('Play').disabled).toBe(false)
    expect(screen.getByText(UNREADABLE)).toBeTruthy()
  })

  it('a slow old failure does not undo a newer good read', async () => {
    let reject: (e: Error) => void = () => {}
    vi.mocked(window.hub.listTracks).mockReturnValueOnce(new Promise((_, r) => (reject = r)))
    await mount()
    await reread()
    expect(src()).toBe(track('a').url)
    await act(async () => reject(new Error('ETIMEDOUT')))
    expect(src()).toBe(track('a').url)
    expect(screen.queryByText(UNREADABLE)).toBeNull()
  })
})

describe('unreadable files', () => {
  it('files that start and then fail end in the message', async () => {
    await mount({ enabled: true })
    for (let i = 0; i < 2; i++) {
      await act(async () => void fireEvent.playing(audio()!))
      await playFor(1)
      expect(screen.queryByText('These files cannot be played')).toBeNull()
      await audioError()
    }
    expect(screen.getByText('These files cannot be played')).toBeTruthy()
  })

  it('a few seconds of music clear an old failure', async () => {
    await mount({ enabled: true })
    await audioError() // a
    await click('Previous track')
    expect(src()).toBe(track('a').url)
    await playFor(5)
    await click('Next track')
    await audioError() // b, while a has played since
    expect(screen.queryByText('These files cannot be played')).toBeNull()
    expect(src()).toBe(track('a').url)
  })

  it('a jump with the slider is not progress', async () => {
    files = { hsr: [track('a')] }
    await mount({ enabled: true })
    await audioError()
    await click('Play')
    audio()!.currentTime = 50
    await act(async () => void fireEvent.timeUpdate(audio()!))
    await audioError()
    expect(screen.getByText('These files cannot be played')).toBeTruthy()
  })

  it('browsing over a bad file while paused never gives up when a good one exists', async () => {
    await mount()
    for (let i = 0; i < 6; i++) {
      await click('Next track')
      expect(src()).toBe(track('b').url)
      await audioError()
      expect(src()).toBe(track('a').url)
    }
    expect(screen.queryByText('These files cannot be played')).toBeNull()
  })

  it('Previous onto a bad file goes on backwards', async () => {
    files = { hsr: [track('a'), track('b'), track('c')] }
    await mount()
    await click('Previous track')
    expect(src()).toBe(track('c').url)
    await audioError()
    expect(src()).toBe(track('b').url)
  })

  it('Next on a single bad file loads it again', async () => {
    const load = vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
    files = { hsr: [track('a')] }
    await mount({ enabled: true })
    await audioError()
    await click('Next track')
    expect(load).toHaveBeenCalledTimes(1)
    await audioError()
    expect(screen.getByText('These files cannot be played')).toBeTruthy()
  })

  it('the pause that follows a failure is not saved', async () => {
    files = { hsr: [track('a')] }
    await mount({ enabled: true })
    await audioError()
    setAudio({ paused: true, ended: false })
    await act(async () => void fireEvent.pause(audio()!))
    expect(saved).toEqual([])
  })

  it('nor the one that comes just before the error is handled', async () => {
    await mount({ enabled: true })
    setAudio({ paused: true, ended: false, error: { code: 3 } })
    await act(async () => void fireEvent.pause(audio()!))
    expect(saved).toEqual([])
  })

  it('the pause of a media key is saved', async () => {
    await mount({ enabled: true })
    setAudio({ paused: true, ended: false })
    await act(async () => void fireEvent.pause(audio()!))
    expect(saved).toEqual([{ enabled: false }])
  })
})

it('time and duration reported together are both kept', async () => {
  await mount()
  const a = audio()!
  Object.defineProperty(a, 'duration', { value: 100, configurable: true })
  a.currentTime = 7
  await act(async () => {
    fireEvent.durationChange(a)
    fireEvent.timeUpdate(a)
  })
  expect(slider('Seek').getAttribute('aria-valuetext')).toBe('0:07 of 1:40')
})

describe('focus', () => {
  it('Play in a collapsed YouTube player keeps the focus on Play/Pause', async () => {
    files = {}
    await mount()
    await click('Collapse player')
    button('Play').focus()
    await click('Play')
    expect(document.activeElement).toBe(button('Pause'))
  })
})

describe('Shorts and videos of others in a shipped playlist', () => {
  const at = (playlistIndex: number): void => say('infoDelivery', { playlistIndex })
  const EXCLUDED = 'This playlist has no official music to play'
  beforeEach(() => {
    files = {}
  })
  const begin = async (count = 5): Promise<void> => {
    await mount()
    await startYoutube(count)
  }

  it('one that comes up is passed over once, before it is heard', async () => {
    facts = { v2: SHORT }
    await begin()
    say('onStateChange', 1)
    at(1)
    sent = []
    at(2)
    at(2)
    say('infoDelivery', { currentTime: 1 })
    expect(sent).toEqual([{ func: 'playVideoAt', args: [3] }])
    at(3)
    at(2)
    expect(sent).toHaveLength(2)
  })

  it('videos of other uploaders too', async () => {
    facts = { v1: { ...OFFICIAL, author: 'NARUMI' } }
    await begin()
    sent = []
    at(1)
    expect(sent).toEqual([{ func: 'playVideoAt', args: [2] }])
  })

  it('Next and Previous jump over them', async () => {
    facts = { v1: SHORT, v2: SHORT }
    await begin()
    say('onStateChange', 1)
    sent = []
    await click('Next track')
    expect(sent).toEqual([{ func: 'playVideoAt', args: [3] }])
    at(3)
    say('onStateChange', 1)
    sent = []
    await click('Previous track')
    expect(sent).toEqual([{ func: 'playVideoAt', args: [0] }])
  })

  it("follows the direction of YouTube's own previous button", async () => {
    facts = { v2: SHORT }
    await begin()
    say('onStateChange', 1)
    at(3)
    sent = []
    at(2)
    expect(sent).toEqual([{ func: 'playVideoAt', args: [1] }])
  })

  it('a playlist that begins with one starts from the first song', async () => {
    facts = { v0: SHORT }
    await begin()
    expect(funcs()).not.toContain('playVideo')
    expect(sent).toContainEqual({ func: 'playVideoAt', args: [1] })
  })

  it('waits for the answer about the first video, but not forever', async () => {
    vi.mocked(window.hub.checkVideo).mockReturnValue(new Promise(() => {}))
    await mount()
    vi.useFakeTimers()
    await startYoutube()
    expect(funcs()).not.toContain('playVideo')
    act(() => void vi.advanceTimersByTime(4000))
    expect(funcs()).toContain('playVideo')
  })

  it('an answer that comes while the video plays still passes it over', async () => {
    let answer: (a: { facts: VideoFacts }) => void = () => {}
    await mount()
    vi.mocked(window.hub.checkVideo).mockImplementation((id) =>
      id === 'v1' ? new Promise((r) => (answer = r)) : Promise.resolve({ facts: OFFICIAL })
    )
    await startYoutube()
    at(1)
    say('onStateChange', 1)
    sent = []
    await act(async () => answer({ facts: SHORT }))
    expect(sent).toEqual([{ func: 'playVideoAt', args: [2] }])
  })

  it('without a clear answer the video is played', async () => {
    facts = { v0: null, v1: null }
    await begin()
    expect(funcs()).toContain('playVideo')
    sent = []
    at(1)
    expect(sent).toEqual([])
  })

  it('a failed check does not stop the music', async () => {
    vi.mocked(window.hub.checkVideo).mockRejectedValue(new Error('x'))
    await begin()
    expect(funcs()).toContain('playVideo')
  })

  it('only excluded videos: a message, no loop', async () => {
    facts = { v0: SHORT, v1: SHORT, v2: SHORT }
    await begin(3)
    expect(screen.getByText(EXCLUDED)).toBeTruthy()
    expect(frame()).toBeNull()
    expect(funcs()).not.toContain('playVideoAt')
  })

  it('do not start the music while it is paused; Play goes on with a song', async () => {
    facts = { v2: SHORT }
    await begin()
    say('onStateChange', 1)
    await click('Pause')
    sent = []
    at(2)
    expect(sent).toEqual([])
    await click('Play')
    expect(sent).toEqual([{ func: 'playVideoAt', args: [3] }])
  })

  it('are not counted as failures', async () => {
    facts = { v1: SHORT }
    await begin(3)
    for (let i = 0; i < 12; i++) {
      at(1)
      at(2)
      at(0)
    }
    expect(frame()).not.toBeNull()
  })

  it('a video that fails is followed by a song, not by a Short', async () => {
    facts = { v1: SHORT }
    await begin()
    sent = []
    say('onError', 150)
    expect(sent).toEqual([{ func: 'playVideoAt', args: [2] }])
  })

  it('asks again when main says so: a failure does not switch the filter off', async () => {
    vi.useFakeTimers()
    const check = vi.mocked(window.hub.checkVideo)
    check.mockResolvedValue({ facts: null, retryIn: 60_000 })
    await begin()
    expect(funcs()).toContain('playVideo')
    say('onStateChange', 1)
    const calls = check.mock.calls.length
    expect(calls).toBe(5)
    await act(async () => void (await vi.advanceTimersByTimeAsync(59_000)))
    expect(check).toHaveBeenCalledTimes(calls)
    check.mockImplementation(async (id) => ({ facts: id === 'v1' ? SHORT : OFFICIAL }))
    await act(async () => void (await vi.advanceTimersByTimeAsync(2000)))
    expect(check).toHaveBeenCalledTimes(calls * 2)
    sent = []
    at(1)
    expect(sent).toEqual([{ func: 'playVideoAt', args: [2] }])
    await act(async () => void (await vi.advanceTimersByTimeAsync(600_000)))
    expect(check).toHaveBeenCalledTimes(calls * 2)
  })

  it('asks again after a failed call too, and stops with the playlist', async () => {
    vi.useFakeTimers()
    const check = vi.mocked(window.hub.checkVideo)
    check.mockRejectedValue(new Error('x'))
    await begin()
    const calls = check.mock.calls.length
    await act(async () => void (await vi.advanceTimersByTimeAsync(61_000)))
    expect(check).toHaveBeenCalledTimes(calls * 2)
    await go('sp')
    await act(async () => void (await vi.advanceTimersByTimeAsync(600_000)))
    expect(check).toHaveBeenCalledTimes(calls * 2)
  })

  it('checks the current and the next videos first, also after a jump', async () => {
    const answers: (() => void)[] = []
    const check = vi.mocked(window.hub.checkVideo)
    check.mockImplementation(() => new Promise((r) => answers.push(() => r({ facts: OFFICIAL }))))
    await begin(20)
    const next = async (n: number): Promise<void> => {
      for (let i = 0; i < n; i++) await act(async () => answers.shift()!())
    }
    await next(4)
    expect(check.mock.calls.map(([id]) => id)).toEqual(['v0', 'v1', 'v2', 'v3', 'v19'])
    at(10)
    await next(3)
    expect(check.mock.calls.slice(5).map(([id]) => id)).toEqual(['v10', 'v11', 'v12'])
  })

  it('the videos known to be excluded are passed over before any answer', async () => {
    vi.mocked(window.hub.checkVideo).mockResolvedValue({ facts: null, retryIn: 60_000 })
    await mount()
    await go('czn')
    await click('Play')
    listenTo()
    say('onReady')
    say('infoDelivery', {
      playlist: ['xSXDPwGMGu0', 'GxT66LIBcE8', 'rx3yS0tJUrw'],
      playlistIndex: 0
    })
    await act(async () => {})
    say('onStateChange', 1)
    sent = []
    at(1)
    expect(sent).toEqual([{ func: 'playVideoAt', args: [2] }])
  })

  describe('an error right after one was passed over', () => {
    beforeEach(async () => {
      facts = { v1: SHORT }
      await begin()
      say('onStateChange', 1)
      vi.useFakeTimers()
      at(1)
      sent = []
      say('onError', 150)
    })
    it('belongs to it when the next song then plays', () => {
      at(2)
      say('onStateChange', 3)
      say('onStateChange', 1)
      act(() => void vi.advanceTimersByTime(20_000))
      expect(sent).toEqual([])
      expect(frame()).not.toBeNull()
    })
    it('belongs to the next song when YouTube never gets to it', () => {
      expect(sent).toEqual([])
      act(() => void vi.advanceTimersByTime(3000))
      expect(sent).toEqual([{ func: 'playVideoAt', args: [3] }])
    })
    it('or when it is announced and never plays', () => {
      at(2)
      act(() => void vi.advanceTimersByTime(3000))
      expect(sent).toEqual([])
      act(() => void vi.advanceTimersByTime(10_000))
      expect(sent).toEqual([{ func: 'playVideoAt', args: [3] }])
    })
    // second by second, so that React renders in between as it does in the app
    const wait = (ms: number): void => {
      for (let t = 0; t < ms; t += 1000) act(() => void vi.advanceTimersByTime(1000))
    }
    it('is forgotten when the user picks another song', async () => {
      at(2)
      await click('Next track')
      at(3)
      say('onStateChange', 3)
      sent = []
      wait(60_000)
      expect(sent).toEqual([])
    })
    it('or picks it before YouTube has announced the next one', async () => {
      await click('Next track')
      expect(sent).toEqual([{ func: 'playVideoAt', args: [3] }])
      at(3)
      wait(60_000)
      expect(sent).toHaveLength(1)
    })
    it("or picks it with YouTube's own controls", () => {
      at(2)
      at(4)
      wait(60_000)
      expect(sent).toEqual([])
    })
    it('is forgotten after real progress when "playing" came before the new index', () => {
      say('onStateChange', 1)
      at(2)
      for (let t = 0; t <= 4; t++) say('infoDelivery', { currentTime: t })
      wait(60_000)
      expect(sent).toEqual([])
    })
    it('"playing" before the new index is no proof by itself', () => {
      say('onStateChange', 1)
      at(2)
      wait(13_000)
      expect(sent).toEqual([{ func: 'playVideoAt', args: [3] }])
    })
    it('a slow song may buffer for longer, but not forever', () => {
      at(2)
      say('onStateChange', -1)
      say('onStateChange', 3)
      wait(40_000)
      expect(sent).toEqual([])
      wait(10_000)
      expect(sent).toEqual([{ func: 'playVideoAt', args: [3] }])
    })
    it('a slow song that then plays is not skipped', () => {
      at(2)
      say('onStateChange', 3)
      wait(30_000)
      say('onStateChange', 1)
      wait(60_000)
      expect(sent).toEqual([])
    })
    it.each([true, false])(
      'is kept during a pause (next song announced: %s)',
      async (announced) => {
        if (announced) at(2)
        await click('Pause')
        wait(60_000)
        expect(funcs()).not.toContain('playVideoAt')
        await click('Play')
        wait(13_000)
        expect(sent.filter((c) => c.func === 'playVideoAt')).toEqual([
          { func: 'playVideoAt', args: [3] }
        ])
      }
    )
    it('late reports of the passed video do not bring the blocked song back', () => {
      wait(3000)
      at(1)
      expect(sent).toEqual([{ func: 'playVideoAt', args: [3] }])
    })
    it('an error of the next song itself counts at once', () => {
      at(2)
      say('onError', 150)
      expect(sent).toEqual([{ func: 'playVideoAt', args: [3] }])
      at(3)
      say('onStateChange', 1)
      act(() => void vi.advanceTimersByTime(20_000))
      expect(sent).toHaveLength(1)
    })
  })

  describe('a playlist that is already checked starts at once', () => {
    const back = async (): Promise<void> => {
      sent = []
      listenTo()
      say('onReady')
      say('infoDelivery', { playlist: ['v0', 'v1', 'v2'], playlistIndex: 0 })
      await act(async () => {})
    }
    beforeEach(async () => {
      vi.useFakeTimers()
      facts = { v0: null }
      await begin(3)
      say('onStateChange', 1)
      vi.mocked(window.hub.checkVideo).mockClear()
    })
    afterEach(() => expect(window.hub.checkVideo).not.toHaveBeenCalled())

    it('after changing game and coming back', async () => {
      await go('sp')
      expect(frame()).toBeNull()
      await go('hsr')
      await back()
      expect(funcs()).toContain('playVideo')
    })
    it('after a failure', async () => {
      say('onError', 153)
      expect(frame()).toBeNull()
      await click('Play')
      await back()
      expect(funcs()).toContain('playVideo')
    })
  })

  it('all checked, the first excluded: starts at once from the first song', async () => {
    vi.useFakeTimers()
    facts = { v0: SHORT }
    await begin(3)
    await go('sp')
    await go('hsr')
    sent = []
    listenTo()
    say('onReady')
    say('infoDelivery', { playlist: ['v0', 'v1', 'v2'], playlistIndex: 0 })
    await act(async () => {})
    expect(sent).toContainEqual({ func: 'playVideoAt', args: [1] })
    expect(funcs()).not.toContain('playVideo')
  })

  it('Previous right after one was passed over goes back past it', async () => {
    facts = { v1: SHORT }
    await begin()
    say('onStateChange', 1)
    at(1)
    sent = []
    await click('Previous track')
    expect(sent).toEqual([{ func: 'playVideoAt', args: [0] }])
    at(1)
    at(0)
    say('onStateChange', 1)
    expect(sent).toHaveLength(1)
  })

  it('a late "playing" of the one passed over is not the sound of the next song', async () => {
    facts = { v1: SHORT }
    await begin()
    say('onStateChange', 1)
    vi.useFakeTimers()
    at(1)
    say('onStateChange', 1)
    at(2)
    act(() => void vi.advanceTimersByTime(16_000))
    expect(screen.getByText(/The video has not started/)).toBeTruthy()
  })

  it('"The video has not started" does not flash while a held error is about to skip the song', async () => {
    facts = { v1: SHORT }
    await begin()
    say('onStateChange', 1)
    vi.useFakeTimers()
    at(1)
    act(() => void vi.advanceTimersByTime(14_000))
    say('onError', 150)
    sent = []
    act(() => void vi.advanceTimersByTime(1500))
    expect(screen.queryByText(/The video has not started/)).toBeNull()
    act(() => void vi.advanceTimersByTime(1000))
    expect(sent).toEqual([{ func: 'playVideoAt', args: [3] }])
  })

  it('a held error leads to one skip only, even when React is late to render', async () => {
    facts = { v1: SHORT }
    await begin()
    say('onStateChange', 1)
    vi.useFakeTimers()
    at(1)
    say('onError', 150)
    sent = []
    act(() => void vi.advanceTimersByTime(60_000))
    expect(sent).toEqual([{ func: 'playVideoAt', args: [3] }])
  })

  it('a song that plays just before the time is up is not skipped, even when React is late to render', async () => {
    facts = { v1: SHORT }
    await begin()
    say('onStateChange', 1)
    vi.useFakeTimers()
    at(1)
    say('onError', 150)
    at(2)
    sent = []
    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          data: JSON.stringify({ event: 'onStateChange', info: 1 }),
          origin: YT,
          source: frame()!.contentWindow
        })
      )
      vi.advanceTimersByTime(60_000)
    })
    expect(sent).toEqual([])
  })

  it('each video is asked for once', async () => {
    await begin()
    await go('zzz')
    await go('hsr')
    await startYoutubeAgain()
    const ids = vi.mocked(window.hub.checkVideo).mock.calls.map(([id]) => id)
    expect(ids).toHaveLength(new Set(ids).size)
  })
  const startYoutubeAgain = async (): Promise<void> => {
    listenTo()
    say('onReady')
    say('infoDelivery', { playlist: ['v0', 'v1'], playlistIndex: 0 })
    await act(async () => {})
  }
})

describe('an error that comes while paused', () => {
  const NOT_STARTED = /The video has not started/
  const at = (playlistIndex: number): void => say('infoDelivery', { playlistIndex })
  const paused = async (music: Partial<MusicSettings> = {}, count = 3): Promise<void> => {
    files = {}
    await mount(music)
    await startYoutube(count)
    say('onStateChange', 1)
    at(1)
    await click('Pause')
    say('onError', 150)
    sent = []
  }

  it.each([
    ['a shipped playlist', {}],
    ['a personal playlist', { customPlaylists: { hsr: 'PLmineminemineminemine' } }]
  ])('%s: the song is skipped after Play', async (_n, music) => {
    await paused(music)
    expect(sent).toEqual([])
    await click('Play')
    expect(sent).toEqual([{ func: 'playVideoAt', args: [2] }])
    at(2)
    say('onStateChange', 1)
    await click('Pause')
    sent = []
    await click('Play')
    expect(funcs()).toEqual(['playVideo'])
  })

  it('the only video: a message instead of silence', async () => {
    await paused({}, 1)
    await click('Play')
    expect(screen.getByText('YouTube does not allow this playlist here')).toBeTruthy()
  })

  it.each([
    ['another song was picked in YouTube', () => at(2)],
    ['it played after all', () => say('onStateChange', 1)]
  ])('is forgotten when %s', async (_n, event) => {
    await paused()
    event()
    if (screen.queryByRole('button', { name: 'Pause' })) await click('Pause')
    sent = []
    await click('Play')
    expect(funcs()).toEqual(['playVideo'])
  })

  it('is forgotten when Next was pressed', async () => {
    await paused()
    await click('Next track')
    expect(funcs()).toEqual(['nextVideo'])
    await click('Play')
    expect(funcs()).toEqual(['nextVideo', 'playVideo'])
  })

  describe('nothing happens after', () => {
    const wait = (ms: number): void => act(() => void vi.advanceTimersByTime(ms))
    beforeEach(async () => {
      vi.useFakeTimers()
      files = {}
      await mount()
      await startYoutube()
      say('onStateChange', 1)
      wait(60_000)
      expect(screen.queryByText(NOT_STARTED)).toBeNull()
    })

    it('Play, although it had started before: the message, each time', async () => {
      for (let i = 0; i < 2; i++) {
        await click('Pause')
        wait(60_000)
        expect(screen.queryByText(NOT_STARTED)).toBeNull()
        await click('Play')
        wait(14_000)
        expect(screen.queryByText(NOT_STARTED)).toBeNull()
        wait(2000)
        expect(screen.getByText(NOT_STARTED)).toBeTruthy()
      }
      say('onStateChange', 1)
      expect(screen.queryByText(NOT_STARTED)).toBeNull()
    })
    it('Next', async () => {
      await click('Next track')
      wait(16_000)
      expect(screen.getByText(NOT_STARTED)).toBeTruthy()
    })
    const shown = (): boolean => screen.queryByText(NOT_STARTED) !== null

    it.each([
      ['buffering', 3],
      ['an advert or anything else before the song', -1]
    ])('Play with %s: the message only after 45 s', async (_n, state) => {
      await click('Pause')
      await click('Play')
      wait(5000)
      say('onStateChange', state)
      wait(39_000)
      expect(shown()).toBe(false)
      wait(2000)
      expect(shown()).toBe(true)
      say('onStateChange', 1)
      expect(shown()).toBe(false)
    })
    it('a player that answers after the message takes it back for the rest of the 45 s', async () => {
      await click('Next track')
      wait(16_000)
      expect(shown()).toBe(true)
      at(1)
      say('onStateChange', 3)
      expect(shown()).toBe(false)
      wait(28_000)
      expect(shown()).toBe(false)
      wait(2000)
      expect(shown()).toBe(true)
    })
    it('Next, with a late "playing" of the song before', async () => {
      await click('Next track')
      say('onStateChange', 1)
      at(1)
      wait(16_000)
      expect(shown()).toBe(true)
    })
    it('Next, when the song before went on for a while', async () => {
      await click('Next track')
      for (let t = 10; t < 16; t++) say('infoDelivery', { currentTime: t })
      at(1)
      wait(16_000)
      expect(shown()).toBe(true)
    })
    it('Next from the last song, when that one went on for a while', async () => {
      at(2)
      say('onStateChange', 1)
      await click('Next track')
      for (let t = 10; t < 16; t++) say('infoDelivery', { currentTime: t })
      at(0)
      wait(16_000)
      expect(shown()).toBe(true)
    })
    it('Next in a playlist of one video: it plays again, no message', async () => {
      say('infoDelivery', { playlist: ['v0'], playlistIndex: 0 })
      await click('Next track')
      say('onStateChange', 1)
      wait(60_000)
      expect(shown()).toBe(false)
    })
    it('Previous on the first song: it plays again, no message', async () => {
      await click('Previous track')
      say('onStateChange', 1)
      wait(60_000)
      expect(shown()).toBe(false)
    })
    it("Next, then back in YouTube's own controls: no message", async () => {
      await click('Next track')
      at(1)
      at(0)
      say('onStateChange', 1)
      wait(60_000)
      expect(shown()).toBe(false)
    })
    it('a move inside YouTube during the wait starts it again', async () => {
      await click('Next track')
      at(1)
      wait(10_000)
      at(2)
      wait(14_000)
      expect(shown()).toBe(false)
      wait(2000)
      expect(shown()).toBe(true)
    })
    it('a state that comes just before the new index counts as an answer', async () => {
      await click('Next track')
      say('onStateChange', 3)
      at(1)
      wait(44_000)
      expect(shown()).toBe(false)
      wait(2000)
      expect(shown()).toBe(true)
    })
    it.each([
      ['Next in a playlist of one video', 'Next track', ['v0']],
      ['Previous on the first song', 'Previous track', ['v0', 'v1', 'v2']]
    ])('%s: the late report of our own pause is not an answer', async (_n, name, playlist) => {
      say('infoDelivery', { playlist, playlistIndex: 0 })
      await click('Pause')
      await click(name)
      say('onStateChange', 2)
      wait(14_000)
      expect(shown()).toBe(false)
      wait(2000)
      expect(shown()).toBe(true)
      // a later one comes from the user
      say('onStateChange', 2)
      wait(1000)
      expect(shown()).toBe(false)
    })
    it('YouTube went to the next song by itself', () => {
      at(1)
      wait(16_000)
      expect(shown()).toBe(true)
      say('onStateChange', 1)
      expect(shown()).toBe(false)
    })
    it.each(['Next track', 'Previous track'])('%s from a pause', async (name) => {
      at(1)
      say('onStateChange', 1)
      await click('Pause')
      wait(5000)
      await click(name)
      wait(14_000)
      expect(shown()).toBe(false)
      wait(2000)
      expect(shown()).toBe(true)
    })
    it('Pause cancels the wait', async () => {
      await click('Next track')
      wait(5000)
      await click('Pause')
      wait(60_000)
      expect(shown()).toBe(false)
    })
    it("a pause in YouTube's own controls too, after Next from a pause", async () => {
      await click('Pause')
      await click('Next track')
      at(1)
      say('onStateChange', 2)
      wait(60_000)
      expect(shown()).toBe(false)
    })
    it('the late report of our own pause does not cancel the wait for Next', async () => {
      await click('Pause')
      await click('Next track')
      say('onStateChange', 2)
      wait(16_000)
      expect(shown()).toBe(true)
    })
    it('no message when the music goes on without a new "playing"', async () => {
      await click('Pause')
      await click('Play')
      for (let t = 10; t < 16; t++) say('infoDelivery', { currentTime: t })
      wait(60_000)
      expect(screen.queryByText(NOT_STARTED)).toBeNull()
    })
  })
})

describe('personal playlist', () => {
  const MINE = 'PLmineminemineminemine'
  const mine = { customPlaylists: { hsr: MINE } }
  const REFUSED = 'This playlist cannot be played. It must be public or unlisted.'
  beforeEach(() => {
    files = {}
  })

  it('plays in place of the official one, everything in it, and says so', async () => {
    facts = { v0: SHORT, v1: SHORT }
    await mount()
    expect(screen.getByText(/^Official/)).toBeTruthy()
    cleanup()
    await mount(mine)
    expect(screen.queryByText(/^Official/)).toBeNull()
    expect(screen.getAllByText('Your playlist').length).toBeGreaterThan(0)
    await startYoutube()
    expect(new URL(frame()!.src).searchParams.get('list')).toBe(MINE)
    expect(funcs()).toContain('playVideo')
    sent = []
    say('infoDelivery', { playlistIndex: 1 })
    expect(sent).toEqual([])
    expect(window.hub.checkVideo).not.toHaveBeenCalled()
  })

  it('works for a game without an official one', async () => {
    await mount({ customPlaylists: { sp: MINE } })
    await go('sp')
    await click('Play')
    expect(new URL(frame()!.src).searchParams.get('list')).toBe(MINE)
  })

  it('one that cannot be opened: message and the way back, no silent change', async () => {
    await mount(mine)
    await click('Play')
    listenTo()
    // what YouTube sends for a private, deleted or wrong playlist
    say('initialDelivery', { playlistIndex: -1, playlist: null })
    say('onReady')
    say('onError', 150)
    expect(screen.getByText(REFUSED)).toBeTruthy()
    expect(frame()).toBeNull()
    await click('Use the official playlist')
    expect(controls.settings().customPlaylists).toEqual({ hsr: '' })
    expect(screen.queryByText(REFUSED)).toBeNull()
    expect(frame()!.src).not.toContain(MINE)
  })

  it('the message shows in the collapsed player too', async () => {
    await mount(mine)
    await click('Collapse player')
    await click('Play')
    listenTo()
    say('onReady')
    say('onError', 150)
    expect(screen.getByText(REFUSED)).toBeTruthy()
  })

  it('the way back is in the collapsed player too, and focus stays where it is', async () => {
    await mount(mine)
    await click('Collapse player')
    button('Play').focus()
    await click('Play')
    listenTo()
    say('onReady')
    say('onError', 150)
    expect(document.activeElement).toBe(button('Play'))
    await click('Use the official playlist')
    expect(controls.settings().customPlaylists).toEqual({ hsr: '' })
    expect(frame()!.src).not.toContain(MINE)
    expect(button('Expand player')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Use the official playlist' })).toBeNull()
  })

  describe('focus around the way back', () => {
    const NAME = 'Use the official playlist'
    /** the personal playlist does not start: the button is there, next to the video */
    const stall = async (collapsed: boolean): Promise<void> => {
      vi.useFakeTimers()
      await mount(mine)
      await startYoutube()
      if (collapsed) await click('Collapse player')
    }
    const appear = (): void => act(() => void vi.advanceTimersByTime(16_000))

    it.each([true, false])(
      'stays on the page when the button only comes and goes (collapsed: %s)',
      async (c) => {
        await stall(c)
        ;(document.activeElement as HTMLElement).blur()
        appear()
        expect(button(NAME)).toBeTruthy()
        expect(document.activeElement).toBe(document.body)
        say('onStateChange', 1)
        expect(screen.queryByRole('button', { name: NAME })).toBeNull()
        expect(document.activeElement).toBe(document.body)
      }
    )
    it.each([true, false])(
      'goes to Pause when the focused button vanishes (collapsed: %s)',
      async (c) => {
        await stall(c)
        appear()
        act(() => button(NAME).focus())
        say('onStateChange', 1)
        expect(document.activeElement).toBe(button('Pause'))
      }
    )
    it.each([true, false])('stays away after a click elsewhere (collapsed: %s)', async (c) => {
      await stall(c)
      appear()
      act(() => button(NAME).focus())
      act(() => button(NAME).blur())
      say('onStateChange', 1)
      expect(document.activeElement).toBe(document.body)
    })
    it.each([true, false])('goes to Pause when it was pressed (collapsed: %s)', async (c) => {
      await stall(c)
      appear()
      ;(document.activeElement as HTMLElement).blur()
      // no focus event, as in a window that is not in front
      await click(NAME)
      expect(document.activeElement).toBe(button('Pause'))
    })
    it('Tab follows what is seen: next to the video the button is the last one', async () => {
      await stall(true)
      appear()
      const names = (): (string | null)[] =>
        [...document.querySelectorAll('.player-mini button')].map(
          (b) => b.getAttribute('aria-label') ?? b.textContent
        )
      expect(names()).toEqual(['Pause', 'Expand player', NAME])
      cleanup()
      await mount(mine)
      await click('Collapse player')
      await click('Play')
      listenTo()
      say('onReady')
      say('onError', 150)
      expect(names()).toEqual(['Play', NAME, 'Expand player'])
    })
  })

  it.each(['collapsed', 'expanded'])(
    '%s: the way back leaves focus on the play button',
    async (state) => {
      await mount(mine)
      if (state === 'collapsed') await click('Collapse player')
      await click('Play')
      listenTo()
      say('onReady')
      say('onError', 150)
      button('Use the official playlist').focus()
      await click('Use the official playlist')
      expect(document.activeElement).toBe(button('Pause'))
    }
  )

  it('no official playlist to go back to: no button', async () => {
    await mount({ customPlaylists: { sp: MINE } })
    await go('sp')
    await click('Play')
    listenTo()
    say('onReady')
    say('onError', 150)
    expect(screen.getByText(REFUSED)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Use the official playlist' })).toBeNull()
  })

  it('YouTube does not answer: the way back is offered', async () => {
    vi.useFakeTimers()
    await mount(mine)
    await click('Play')
    act(() => void vi.advanceTimersByTime(16_000))
    expect(screen.getByText(/YouTube is not responding/)).toBeTruthy()
    await click('Use the official playlist')
    expect(frame()!.src).not.toContain(MINE)
  })

  it('the video does not start: the way back is offered', async () => {
    vi.useFakeTimers()
    await mount(mine)
    await startYoutube()
    act(() => void vi.advanceTimersByTime(16_000))
    expect(screen.getByText(/The video has not started/)).toBeTruthy()
    await click('Use the official playlist')
    expect(frame()!.src).not.toContain(MINE)
  })

  it('an official playlist that does not start offers no such button', async () => {
    vi.useFakeTimers()
    await mount()
    await startYoutube()
    act(() => void vi.advanceTimersByTime(16_000))
    expect(screen.getByText(/The video has not started/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Use the official playlist' })).toBeNull()
  })

  it('one blocked video in it is only skipped', async () => {
    await mount(mine)
    await startYoutube()
    sent = []
    say('onError', 150)
    expect(sent).toEqual([{ func: 'playVideoAt', args: [1] }])
    expect(screen.queryByText(REFUSED)).toBeNull()
  })

  it('saved while music plays: switches; for another game: nothing', async () => {
    await mount()
    await startYoutube()
    say('onStateChange', 1)
    const element = frame()
    act(() => controls.save({ customPlaylists: { zzz: MINE } }))
    expect(frame()).toBe(element)
    act(() => controls.save(mine))
    expect(new URL(frame()!.src).searchParams.get('list')).toBe(MINE)
    expect(button('Pause')).toBeTruthy()
  })

  it('saved while the music is off: stays off', async () => {
    await mount()
    act(() => controls.save(mine))
    expect(frame()).toBeNull()
    expect(button('Play')).toBeTruthy()
    expect(saved).toEqual([])
  })
})

describe('YouTube playback, timing', () => {
  beforeEach(() => {
    files = {}
  })
  const playVideoFor = (seconds: number): void => {
    for (let t = 0; t <= seconds; t++) say('infoDelivery', { currentTime: t })
  }

  it('Next and Previous wait for the player', async () => {
    await mount()
    expect(button('Next track').disabled).toBe(true)
    expect(button('Previous track').disabled).toBe(true)
    await startYoutube()
    expect(button('Next track').disabled).toBe(false)
    expect(button('Previous track').disabled).toBe(false)
  })

  it('videos that start and then fail end in the message', async () => {
    await mount()
    await startYoutube(3)
    for (let i = 0; i < 3; i++) {
      expect(frame()).not.toBeNull()
      say('onStateChange', 1)
      playVideoFor(1)
      say('onError', 150)
    }
    expect(screen.getByText('YouTube does not allow this playlist here')).toBeTruthy()
  })

  it('a few seconds of video start the count again', async () => {
    await mount()
    await startYoutube(3)
    for (let i = 0; i < 6; i++) {
      say('onStateChange', 1)
      playVideoFor(5)
      say('onError', 150)
    }
    expect(frame()).not.toBeNull()
  })

  it('Previous onto a blocked video goes on backwards, also while paused', async () => {
    await mount()
    await startYoutube(5)
    say('infoDelivery', { playlistIndex: 3 })
    await click('Pause')
    await click('Previous track')
    say('infoDelivery', { playlistIndex: 2 })
    sent = []
    say('onError', 150)
    expect(sent).toEqual([{ func: 'playVideoAt', args: [1] }])
  })

  it('a late "playing" right after Pause does not resume', async () => {
    await mount()
    await startYoutube()
    say('onStateChange', 1)
    await click('Pause')
    say('onStateChange', 1)
    expect(button('Play')).toBeTruthy()
    expect(saved.at(-1)).toEqual({ enabled: false })
    // once the pause has settled, play inside the video box counts again
    vi.useFakeTimers()
    say('onStateChange', 2)
    act(() => void vi.advanceTimersByTime(1000))
    say('onStateChange', 1)
    expect(button('Pause')).toBeTruthy()
  })

  it('Play right after Pause works', async () => {
    await mount()
    await startYoutube()
    say('onStateChange', 1)
    await click('Pause')
    await click('Play')
    say('onStateChange', 1)
    expect(button('Pause')).toBeTruthy()
    expect(funcs().at(-1)).toBe('playVideo')
  })

  const connection = (up: boolean): void => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(up)
    act(() => void window.dispatchEvent(new Event(up ? 'online' : 'offline')))
  }
  it('back online: the message goes away, playback waits for Play', async () => {
    connection(false)
    await mount({ enabled: true })
    expect(screen.getByText(/You are offline/)).toBeTruthy()
    connection(true)
    expect(screen.queryByText(/You are offline/)).toBeNull()
    expect(frame()).toBeNull()
    await click('Play')
    expect(frame()).not.toBeNull()
  })

  it('the same when the connection drops during a video', async () => {
    await mount()
    await startYoutube()
    say('onStateChange', 1)
    connection(false)
    say('onError', 5)
    expect(screen.getByText(/You are offline/)).toBeTruthy()
    connection(true)
    expect(screen.queryByText(/You are offline/)).toBeNull()
    expect(frame()).toBeNull()
    expect(button('Play')).toBeTruthy()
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

describe('silence while something else is heard', () => {
  it('files go on after it, and nothing is saved', async () => {
    await mount({ enabled: true })
    play.mockClear()
    await click('other sound')
    expect(pause).toHaveBeenCalled()
    expect(button('Play')).toBeTruthy()
    expect(play).not.toHaveBeenCalled()
    await click('other sound')
    expect(play).toHaveBeenCalledTimes(1)
    expect(saved).toEqual([])
  })
  it('YouTube too; its late "playing" does not break the silence', async () => {
    files = {}
    await mount()
    await startYoutube()
    say('onStateChange', 1)
    saved = []
    sent = []
    await click('other sound')
    expect(funcs()).toContain('pauseVideo')
    say('onStateChange', 1)
    expect(button('Play')).toBeTruthy()
    sent = []
    await click('other sound')
    expect(funcs()).toContain('playVideo')
    expect(saved).toEqual([])
  })
  it('Play comes before it, and music that was off stays off', async () => {
    await mount({ enabled: true })
    await click('other sound')
    await click('Play')
    expect(button('Pause')).toBeTruthy()
    await click('Pause')
    await click('other sound')
    expect(button('Play')).toBeTruthy()
    expect(controls.settings().enabled).toBe(false)
  })
})
