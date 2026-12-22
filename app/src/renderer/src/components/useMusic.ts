import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  useSyncExternalStore,
  type AudioHTMLAttributes,
  type RefObject
} from 'react'
import { GAMES } from '../../../shared/games'
import {
  chooseSource,
  OFFICIAL_PLAYLISTS,
  type LocalTrack,
  type MusicSource,
  type Playlist
} from '../../../shared/music'
import type { GameId } from '../../../shared/types'
import type { MusicSettings } from '../../../main/settings'
import { command, connect, embedUrl, STATE, type FrameEvent } from './youtubeFrame'

/** Everything a skin needs; the skins hold no logic. */
export interface Player {
  game: GameId
  source: MusicSource | null
  /** why a source cannot be picked; no entry when it can */
  reasons: Partial<Record<MusicSource, string>>
  selectSource: (s: MusicSource) => void
  playlists: Playlist[]
  playlistIndex: number
  selectPlaylist: (i: number) => void
  title: string
  subtitle: string
  /** something the user should know: errors, no music */
  message: string | null
  playing: boolean
  /** there is something loaded to move in */
  canSkip: boolean
  toggle: () => void
  next: () => void
  previous: () => void
  /** whole seconds */
  time: number
  duration: number
  seek: (seconds: number) => void
  volume: number
  setVolume: (v: number) => void
  collapsed: boolean
  toggleCollapsed: () => void
}

export interface PlayerMedia {
  /** null without local music */
  audio: AudioHTMLAttributes<HTMLAudioElement> | null
  /** null while no video may be loaded */
  video: { key: string; src: string; title: string } | null
  setFrame: (f: HTMLIFrameElement | null) => void
}

const REASONS: Record<MusicSource, string> = {
  local: 'No files in this folder',
  youtube: 'No official playlist'
}
const MESSAGES = {
  unreadable: 'The music folder cannot be read',
  none: 'No music for this game',
  files: 'These files cannot be played',
  blocked: 'YouTube does not allow this playlist here',
  identity: 'YouTube did not accept the player (error 153)',
  offline: 'You are offline. YouTube needs a connection.',
  silent: 'YouTube is not responding. Check the connection, then press play.',
  stalled: 'The video has not started. YouTube may explain why in the video box.'
}
/** Unplayable videos skipped in a row before giving up, on long playlists. */
const MAX_FAILURES = 10
const SAVE_DELAY = 400
const ANSWER_TIMEOUT = 15000
/** YouTube reports a pause of a few ms between two videos; only a longer one comes from the user. */
const PAUSE_SETTLE = 400
/** After Pause, "playing" messages this late are leftovers from before it. */
const LATE_PLAYING = 1500
/** Seconds of real playback after which earlier failures are forgotten. */
const REAL_PROGRESS = 3

/** Seconds really played in a row; jumps (seeking, a new track) do not count. */
interface Meter {
  last: number
  played: number
}
function advance(m: Meter, time: number): boolean {
  const step = time - m.last
  if (step > 0 && step <= 2) m.played += step
  m.last = time
  return m.played >= REAL_PROGRESS
}

function subscribeOnline(changed: () => void): () => void {
  window.addEventListener('online', changed)
  window.addEventListener('offline', changed)
  return () => {
    window.removeEventListener('online', changed)
    window.removeEventListener('offline', changed)
  }
}

const newRun = (): Meter & {
  index: number
  count: number
  failures: number
  step: number
  /** Next or Previous was pressed: YouTube starts the new video even from a pause */
  moving: boolean
  /** when our Pause was pressed, until YouTube has confirmed it */
  pausedAt: number | null
} => ({
  index: 0,
  count: 0,
  failures: 0,
  step: 1,
  moving: false,
  pausedAt: null,
  last: 0,
  played: 0
})

const NO_TRACKS: LocalTrack[] = []
const NO_PLAYLISTS: Playlist[] = []
const NO_VIDEO = { phase: 'loading' as 'loading' | 'ready' | 'started', title: '' }

export function useMusic(
  game: GameId,
  settings: MusicSettings,
  onSave: (patch: Partial<MusicSettings>) => void
): { player: Player; media: PlayerMedia; audioRef: RefObject<HTMLAudioElement | null> } {
  /** the user wants music; the source may still be unable to play */
  const [on, setOnState] = useState(settings.enabled)
  const [volume, setVolumeState] = useState(settings.volume)
  const [collapsed, setCollapsed] = useState(false)
  const [files, setFiles] = useState<{
    key: string
    tracks: LocalTrack[]
    /** the folder could not be read and no earlier list is known */
    unreadable: boolean
  } | null>(null)
  /** last good list of each folder, for when it cannot be read */
  const known = useRef<Record<string, LocalTrack[]>>({})
  // Positions are kept, so going back to a game finds them again. Local ones are per folder and by URL: the
  // list may change under the song. The index is only for when its file is gone.
  const [trackAt, setTrackAt] = useState<Record<string, { url: string; index: number }>>({})
  const [playlistAt, setPlaylistAt] = useState<Partial<Record<GameId, number>>>({})
  const [failed, setFailed] = useState<{ key: string; message: string } | null>(null)
  const [progress, setProgress] = useState({ key: '', time: 0, duration: 0 })
  const [frameId, setFrameId] = useState<string | null>(null)
  const [frame, setFrame] = useState<HTMLIFrameElement | null>(null)
  const [video, setVideo] = useState(NO_VIDEO)
  const [stalled, setStalled] = useState(false)
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine)
  const audioRef = useRef<HTMLAudioElement>(null)
  /** bookkeeping of the running playlist, read by the next message before React renders */
  const run = useRef(newRun())
  /** same for local files: those that failed and have not played since, and where to go after a failure */
  const local = useRef({ bad: new Set<string>(), step: 1, last: 0, played: 0 })

  // ---- what can be played ----
  const filesKey = `${game}|${settings.dir}`
  const loaded = files?.key === filesKey
  const tracks = loaded ? files.tracks : NO_TRACKS
  const playlists = OFFICIAL_PLAYLISTS[game] ?? NO_PLAYLISTS
  const available = { local: tracks.length > 0, youtube: playlists.length > 0 }
  const unreadable = loaded && files.unreadable
  const saved = settings.source[game]
  // While the folder cannot be read, only an explicit choice of YouTube starts it instead of the files.
  const source =
    loaded && (!unreadable || saved === 'youtube') ? chooseSource(saved, available) : null
  const at = trackAt[filesKey]
  const found = tracks.findIndex((t) => t.url === at?.url)
  const trackIndex = found >= 0 ? found : Math.min(at?.index ?? 0, Math.max(0, tracks.length - 1))
  const track = source === 'local' ? tracks[trackIndex] : undefined
  if (track && (track.url !== at?.url || trackIndex !== at.index))
    setTrackAt((cur) => ({ ...cur, [filesKey]: { url: track.url, index: trackIndex } }))
  const playlistIndex = playlistAt[game] ?? 0
  const playlist = source === 'youtube' ? playlists[playlistIndex] : undefined

  const key = track ? `local|${filesKey}` : playlist ? `youtube|${playlist.playlistId}` : ''
  const failure = failed && failed.key === key ? failed.message : null
  const hidden = source === 'youtube' && collapsed
  // A loaded video may go on from its buffer; a new one is not even tried.
  const offline = playlist !== undefined && !online && frameId !== playlist.playlistId
  const playing = on && key !== '' && !failure && !hidden && !offline
  // Remembered as a failure: when the connection is back, playback waits for Play.
  if (offline && on && !hidden && !failure) setFailed({ key, message: MESSAGES.offline })

  // The frame appears with the first play of a playlist and stays, paused or not, until the source changes.
  const wantedFrame =
    playlist && !failure && (playing || frameId === playlist.playlistId)
      ? playlist.playlistId
      : null
  if (wantedFrame !== frameId) {
    setFrameId(wantedFrame)
    setVideo(NO_VIDEO)
    setStalled(false)
  }

  // Local files: read again when the window gets the focus, the user may have added some. A read that fails
  // changes nothing, and the next focus tries again.
  useEffect(() => {
    let alive = true
    let latest = 0
    const read = async (): Promise<void> => {
      const id = ++latest
      const list = await window.hub.listTracks(game).catch(() => null)
      if (!alive || id !== latest) return
      if (list) known.current[filesKey] = list
      const last = known.current[filesKey]
      const next = { key: filesKey, tracks: last ?? NO_TRACKS, unreadable: !last }
      setFiles((cur) => (JSON.stringify(cur) === JSON.stringify(next) ? cur : next))
    }
    const onFocus = (): void => void read()
    void read()
    window.addEventListener('focus', onFocus)
    return () => {
      alive = false
      window.removeEventListener('focus', onFocus)
    }
  }, [game, filesKey])

  // ---- settings ----
  const setOn = (value: boolean): void => {
    if (value === on) return
    setOnState(value)
    onSave({ enabled: value })
  }
  const pendingVolume = useRef<number | null>(null)
  const flushVolume = useEffectEvent(() => {
    if (pendingVolume.current === null) return
    onSave({ volume: pendingVolume.current })
    pendingVolume.current = null
  })
  useEffect(() => {
    const t = setTimeout(() => flushVolume(), SAVE_DELAY)
    return () => clearTimeout(t)
  }, [volume])
  useEffect(() => {
    const flush = (): void => flushVolume()
    window.addEventListener('pagehide', flush)
    return () => {
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [])

  // ---- local files ----
  const trackUrl = track?.url
  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume / 100
  }, [volume, trackUrl])
  useEffect(() => {
    const audio = audioRef.current
    if (!audio || !trackUrl) return
    // Rejections are changes of track (harmless) or unreadable files (reported by the error event).
    if (playing) audio.play().catch(() => undefined)
    else audio.pause()
  }, [playing, trackUrl])

  const moveTrack = (step: number): void => {
    local.current.step = step
    Object.assign(local.current, { last: 0, played: 0 })
    if (tracks.length === 1 && audioRef.current) {
      // an element that failed stays failed until it loads again
      if (track && local.current.bad.has(track.url)) audioRef.current.load()
      audioRef.current.currentTime = 0
      if (playing) audioRef.current.play().catch(() => undefined)
      return
    }
    const index = (trackIndex + step + tracks.length) % tracks.length
    setTrackAt((cur) => ({ ...cur, [filesKey]: { url: tracks[index].url, index } }))
  }
  const onFileError = (): void => {
    const { bad, step } = local.current
    if (track) bad.add(track.url)
    if (tracks.every((t) => bad.has(t.url))) setFailed({ key, message: MESSAGES.files })
    else moveTrack(step)
  }

  // ---- YouTube ----
  const fail = (message: string): void => {
    setFailed({ key, message })
  }
  const pausedInFrame = useEffectEvent(() => {
    run.current.pausedAt = null
    if (playing) setOn(false)
  })
  const onFrameEvent = useEffectEvent((e: FrameEvent) => {
    const r = run.current
    if (e.type === 'ready') {
      setVideo((v) => (v.phase === 'loading' ? { ...v, phase: 'ready' } : v))
    } else if (e.type === 'info') {
      const { time, duration, title, index, count } = e.info
      if (index !== undefined && index >= 0) r.index = index
      if (count) r.count = count
      if (title) setVideo((v) => (v.title === title ? v : { ...v, title }))
      if (time !== undefined || duration !== undefined) report(time, duration)
      if (time !== undefined && advance(r, time)) Object.assign(r, { failures: 0, step: 1 })
    } else if (e.type === 'error') {
      if (!navigator.onLine) return fail(MESSAGES.offline)
      if (e.code === 153) return fail(MESSAGES.identity)
      if (!playing && !r.moving) return
      Object.assign(r, { last: 0, played: 0 })
      r.failures++
      if (r.failures >= Math.min(r.count || MAX_FAILURES, MAX_FAILURES))
        return fail(MESSAGES.blocked)
      const index = r.index + r.step
      r.index = r.count ? (index + r.count) % r.count : Math.max(0, index)
      command(frame, 'playVideoAt', r.index)
    } else if (e.state === STATE.playing) {
      r.moving = false
      setVideo((v) => (v.phase === 'started' ? v : { ...v, phase: 'started' }))
      setStalled(false)
      const late = r.pausedAt !== null && Date.now() - r.pausedAt < LATE_PLAYING
      if (hidden || late) command(frame, 'pauseVideo')
      else setOn(true)
    } else if (e.state === STATE.ended) {
      if (r.count && r.index === r.count - 1) command(frame, 'playVideoAt', 0)
    }
  })
  useEffect(() => {
    if (!frame) return
    run.current = newRun()
    let pauseTimer: ReturnType<typeof setTimeout> | undefined
    const disconnect = connect(frame, (e) => {
      if (e.type === 'state') clearTimeout(pauseTimer)
      onFrameEvent(e)
      if (e.type === 'state' && e.state === STATE.paused)
        pauseTimer = setTimeout(() => pausedInFrame(), PAUSE_SETTLE)
    })
    return () => {
      clearTimeout(pauseTimer)
      disconnect()
    }
  }, [frame])

  const ready = frame !== null && video.phase !== 'loading'
  useEffect(() => {
    if (ready) command(frame, 'setVolume', volume)
  }, [ready, frame, volume])
  useEffect(() => {
    if (ready) command(frame, playing ? 'playVideo' : 'pauseVideo')
  }, [ready, frame, playing])

  const giveUpWaiting = useEffectEvent(() => {
    if (video.phase === 'loading') fail(MESSAGES.silent)
    else setStalled(true)
  })
  const waiting = playing && source === 'youtube' && video.phase !== 'started'
  useEffect(() => {
    if (!waiting) return
    const t = setTimeout(() => giveUpWaiting(), ANSWER_TIMEOUT)
    return () => clearTimeout(t)
  }, [waiting, frame, video.phase])

  // ---- controls ----
  const progressKey = track ? track.url : key
  const { time, duration } = progress.key === progressKey ? progress : { time: 0, duration: 0 }
  function report(newTime?: number, newDuration?: number): void {
    // Whole seconds: fewer renders, and the slider moves by seconds anyway.
    const whole = (v: number): number => (Number.isFinite(v) ? Math.floor(v) : 0)
    // Several reports can arrive before a render, so what is missing here comes from the latest state.
    setProgress((cur) => {
      const known = cur.key === progressKey ? cur : { time: 0, duration: 0 }
      const next = {
        key: progressKey,
        time: newTime === undefined ? known.time : whole(newTime),
        duration: newDuration === undefined ? known.duration : whole(newDuration)
      }
      const same = cur.key === next.key && cur.time === next.time && cur.duration === next.duration
      return same ? cur : next
    })
  }
  const start = (): void => {
    if (failure && source === 'local') audioRef.current?.load()
    local.current = { bad: new Set(), step: 1, last: 0, played: 0 }
    Object.assign(run.current, { failures: 0, pausedAt: null })
    setFailed(null)
    if (source === 'youtube') setCollapsed(false)
    setOn(true)
  }
  const stop = (): void => {
    Object.assign(run.current, { moving: false, pausedAt: Date.now() })
    setOn(false)
  }
  const move = (step: 1 | -1): void => {
    setFailed(null)
    if (source === 'local') return moveTrack(step)
    const r = run.current
    Object.assign(r, { step, moving: true, failures: 0, pausedAt: null, last: 0, played: 0 })
    if (step === 1 && r.count && r.index === r.count - 1) command(frame, 'playVideoAt', 0)
    else command(frame, step === 1 ? 'nextVideo' : 'previousVideo')
  }

  const message =
    loaded && !source
      ? unreadable
        ? MESSAGES.unreadable
        : MESSAGES.none
      : ((failure === MESSAGES.offline && online ? null : failure) ??
        (stalled && waiting ? MESSAGES.stalled : null))

  const player: Player = {
    game,
    source,
    reasons: loaded
      ? {
          ...(available.local ? {} : { local: unreadable ? MESSAGES.unreadable : REASONS.local }),
          ...(available.youtube ? {} : { youtube: REASONS.youtube })
        }
      : {},
    selectSource: (s) => {
      setFailed(null)
      onSave({ source: { [game]: s } })
    },
    playlists: source === 'youtube' ? playlists : NO_PLAYLISTS,
    playlistIndex,
    selectPlaylist: (i) => setPlaylistAt((cur) => ({ ...cur, [game]: i })),
    title: track?.title ?? (playlist ? video.title || playlist.title : ''),
    subtitle: track ? (GAMES.find((g) => g.id === game)?.name ?? '') : (playlist?.channel ?? ''),
    message,
    playing,
    canSkip: source === 'local' || (source === 'youtube' && ready),
    toggle: () => (playing ? stop() : start()),
    next: () => move(1),
    previous: () => move(-1),
    time,
    duration,
    seek: (s) => {
      if (source === 'local' && audioRef.current) audioRef.current.currentTime = s
      if (source === 'youtube') command(frame, 'seekTo', s, true)
      report(s)
    },
    volume,
    setVolume: (v) => {
      pendingVolume.current = v
      setVolumeState(v)
      // the mute button in YouTube's own controls is separate from the volume
      if (ready && v > 0) command(frame, 'unMute')
    },
    collapsed,
    // Hiding the video means pausing it, and it stays paused at the next start too.
    toggleCollapsed: () => {
      if (!collapsed && source === 'youtube') stop()
      setCollapsed(!collapsed)
    }
  }
  const media: PlayerMedia = {
    audio: track
      ? {
          src: track.url,
          preload: 'metadata',
          onTimeUpdate: (e) => {
            const { currentTime } = e.currentTarget
            report(currentTime)
            if (!advance(local.current, currentTime)) return
            local.current.bad.delete(track.url)
            local.current.step = 1
          },
          onDurationChange: (e) => report(undefined, e.currentTarget.duration),
          onEnded: () => moveTrack(1),
          onError: onFileError,
          // Keyboard media keys; not the pauses that come with the end of a track, a failure or
          // the element going away.
          onPause: (e) => {
            const a = e.currentTarget
            if (playing && a.paused && !a.ended && !a.error && a.isConnected) setOn(false)
          },
          onPlay: (e) => {
            if (!e.currentTarget.paused) setOn(true)
          }
        }
      : null,
    video:
      playlist && frameId === playlist.playlistId
        ? { key: frameId, src: embedUrl(frameId), title: `YouTube: ${playlist.title}` }
        : null,
    setFrame
  }
  return { player, media, audioRef }
}
