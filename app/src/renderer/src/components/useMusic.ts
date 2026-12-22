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

function subscribeOnline(changed: () => void): () => void {
  window.addEventListener('online', changed)
  window.addEventListener('offline', changed)
  return () => {
    window.removeEventListener('online', changed)
    window.removeEventListener('offline', changed)
  }
}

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
  const [files, setFiles] = useState<{ key: string; tracks: LocalTrack[] } | null>(null)
  // positions are per game, so going back to a game finds them again
  const [trackAt, setTrackAt] = useState<Partial<Record<GameId, number>>>({})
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
  const run = useRef({ index: 0, count: 0, failures: 0 })
  const fileFailures = useRef(0)

  // ---- what can be played ----
  const filesKey = `${game}|${settings.dir}`
  const loaded = files?.key === filesKey
  const tracks = loaded ? files.tracks : NO_TRACKS
  const playlists = OFFICIAL_PLAYLISTS[game] ?? NO_PLAYLISTS
  const available = { local: tracks.length > 0, youtube: playlists.length > 0 }
  const source = loaded ? chooseSource(settings.source[game], available) : null
  const trackIndex = Math.min(trackAt[game] ?? 0, Math.max(0, tracks.length - 1))
  const track = source === 'local' ? tracks[trackIndex] : undefined
  const playlistIndex = playlistAt[game] ?? 0
  const playlist = source === 'youtube' ? playlists[playlistIndex] : undefined

  const key = track ? `local|${filesKey}` : playlist ? `youtube|${playlist.playlistId}` : ''
  const failure = failed && failed.key === key ? failed.message : null
  const hidden = source === 'youtube' && collapsed
  // A loaded video may go on from its buffer; a new one is not even tried.
  const offline = playlist !== undefined && !online && frameId !== playlist.playlistId
  const playing = on && key !== '' && !failure && !hidden && !offline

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

  // Local files: read again when the window gets the focus, the user may have added some.
  useEffect(() => {
    let alive = true
    const read = async (): Promise<void> => {
      const list = await window.hub.listTracks(game).catch(() => [])
      if (!alive) return
      setFiles((cur) =>
        cur?.key === filesKey && JSON.stringify(cur.tracks) === JSON.stringify(list)
          ? cur
          : { key: filesKey, tracks: list }
      )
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
    if (tracks.length === 1 && audioRef.current) {
      audioRef.current.currentTime = 0
      if (playing) audioRef.current.play().catch(() => undefined)
      return
    }
    setTrackAt((cur) => ({ ...cur, [game]: (trackIndex + step + tracks.length) % tracks.length }))
  }
  const onFileError = (): void => {
    fileFailures.current++
    if (fileFailures.current >= tracks.length) setFailed({ key, message: MESSAGES.files })
    else moveTrack(1)
  }

  // ---- YouTube ----
  const fail = (message: string): void => {
    setFailed({ key, message })
  }
  const pausedInFrame = useEffectEvent(() => {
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
    } else if (e.type === 'error') {
      if (!navigator.onLine) return fail(MESSAGES.offline)
      if (e.code === 153) return fail(MESSAGES.identity)
      if (!playing) return
      r.failures++
      if (r.failures >= Math.min(r.count || MAX_FAILURES, MAX_FAILURES))
        return fail(MESSAGES.blocked)
      r.index = r.count ? (r.index + 1) % r.count : r.index + 1
      command(frame, 'playVideoAt', r.index)
    } else if (e.state === STATE.playing) {
      r.failures = 0
      setVideo((v) => (v.phase === 'started' ? v : { ...v, phase: 'started' }))
      setStalled(false)
      if (hidden) command(frame, 'pauseVideo')
      else setOn(true)
    } else if (e.state === STATE.ended) {
      if (r.count && r.index === r.count - 1) command(frame, 'playVideoAt', 0)
    }
  })
  useEffect(() => {
    if (!frame) return
    run.current = { index: 0, count: 0, failures: 0 }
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
  function report(nextTime = time, nextDuration = duration): void {
    // Whole seconds: fewer renders, and the slider moves by seconds anyway.
    const next = {
      key: progressKey,
      time: Math.floor(nextTime),
      duration: Number.isFinite(nextDuration) ? Math.floor(nextDuration) : 0
    }
    setProgress((cur) => {
      const same = cur.key === next.key && cur.time === next.time && cur.duration === next.duration
      return same ? cur : next
    })
  }
  const start = (): void => {
    if (failure && source === 'local') audioRef.current?.load()
    fileFailures.current = 0
    setFailed(null)
    if (source === 'youtube') setCollapsed(false)
    setOn(true)
  }
  const move = (step: 1 | -1): void => {
    if (source === 'local') return moveTrack(step)
    const r = run.current
    if (step === 1 && r.count && r.index === r.count - 1) command(frame, 'playVideoAt', 0)
    else command(frame, step === 1 ? 'nextVideo' : 'previousVideo')
  }

  const message =
    loaded && !source
      ? MESSAGES.none
      : (failure ??
        (offline && on ? MESSAGES.offline : null) ??
        (stalled && waiting ? MESSAGES.stalled : null))

  const player: Player = {
    game,
    source,
    reasons: loaded
      ? {
          ...(available.local ? {} : { local: REASONS.local }),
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
    toggle: () => (playing ? setOn(false) : start()),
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
      if (!collapsed && source === 'youtube') setOn(false)
      setCollapsed(!collapsed)
    }
  }
  const media: PlayerMedia = {
    audio: track
      ? {
          src: track.url,
          preload: 'metadata',
          onTimeUpdate: (e) => report(e.currentTarget.currentTime),
          onDurationChange: (e) => report(undefined, e.currentTarget.duration),
          onPlaying: () => {
            fileFailures.current = 0
          },
          onEnded: () => moveTrack(1),
          onError: onFileError,
          // Keyboard media keys; not the pause that comes with the end of a track or with the element going away.
          onPause: (e) => {
            const a = e.currentTarget
            if (a.paused && !a.ended && a.isConnected) setOn(false)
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
