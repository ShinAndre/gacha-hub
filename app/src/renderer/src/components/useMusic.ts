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
  isOfficialMusic,
  KNOWN_EXCLUDED,
  OFFICIAL_PLAYLISTS,
  type LocalTrack,
  type MusicSource,
  type Playlist,
  type VideoAnswer,
  type VideoFacts
} from '../../../shared/music'
import type { GameId } from '../../../shared/types'
import type { MusicSettings } from '../../../main/settings'
import { NARROW } from '../useNarrow'
import { answered, arrived, begin, ended, SILENT, SLOW, timeUp, type Attempt } from './attempt'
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
  /** way back when the personal playlist cannot be played */
  useOfficial?: () => void
  playing: boolean
  /** there is something loaded to move in */
  canSkip: boolean
  toggle: () => void
  /** silence while something else is heard; the music goes on after it, and nothing is saved */
  hold: (on: boolean) => void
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
  local: 'No local files for this game',
  youtube: 'No official playlist'
}
const MESSAGES = {
  unreadable: 'The music folder cannot be read',
  none: 'No music for this game',
  files: 'These files cannot be played',
  excluded: 'This playlist has no official music to play',
  personal: 'This playlist cannot be played. It must be public or unlisted.',
  blocked: 'YouTube does not allow this playlist here',
  identity: 'YouTube did not accept the player (error 153)',
  offline: 'You are offline. YouTube needs a connection.',
  silent: 'YouTube is not responding. Check the connection, then press play.',
  stalled: 'The video has not started. YouTube may explain why in the video box.'
}
/** With a personal playlist these offer the way back to the official one. */
const WAY_BACK = [MESSAGES.personal, MESSAGES.silent, MESSAGES.stalled]
/** Unplayable videos skipped in a row before giving up, on long playlists. */
const MAX_FAILURES = 10
const SAVE_DELAY = 400
/** Longest wait for the answer about the first video; then it plays, whatever it is. */
const CHECK_TIMEOUT = 3000
/** Next try when main could not even be asked about a video. */
const CHECK_RETRY = 60_000
/** Videos after the current one that are checked before all others, then the one before it. */
const CHECK_AHEAD = 3
/**
 * An error may still be about the video just passed over. It is about the next one if YouTube has not
 * announced that one after the first time, or has not played it after the second. A song that is loading then
 * gets until the third.
 */
const DOUBT = [2000, 12_000, 45_000]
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

const isPaused = (e: FrameEvent): boolean => e.type === 'state' && e.state === STATE.paused

const newRun = (): Meter & {
  index: number
  ids: string[]
  failures: number
  step: number
  /** Next or Previous was pressed: YouTube starts the new video even from a pause */
  moving: boolean
  /** when our Pause was pressed, until YouTube has confirmed it */
  pausedAt: number | null
  /** Next or Previous came before that: the next "paused" is still about our Pause */
  unconfirmed: boolean
  /** place of the excluded video just passed over: YouTube keeps reporting it for a moment */
  passed: number | null
  /** errors held so far */
  held: number
  /** number of the held error, see NO_VIDEO; here it is gone at once, there only when React renders */
  doubt: number
  /** place of the song that failed while the music was paused: Play goes on from there */
  blocked: number | null
  /** times we have asked for a song to play */
  attempts: number
  /** place YouTube named last; `index` is already the one we asked for */
  reported: number | null
  /** the last state YouTube gave since we asked for a video */
  buffering: boolean
} => ({
  index: 0,
  ids: [],
  failures: 0,
  step: 1,
  moving: false,
  pausedAt: null,
  unconfirmed: false,
  passed: null,
  held: 0,
  doubt: 0,
  blocked: null,
  attempts: 1,
  reported: null,
  buffering: false,
  last: 0,
  played: 0
})

const NO_TRACKS: LocalTrack[] = []
const NO_PLAYLISTS: Playlist[] = []
const NO_VIDEO = {
  phase: 'loading' as 'loading' | 'ready',
  /** the song that was asked for and has not been heard yet */
  attempt: begin(1, 0, null, false) as Attempt | null,
  title: '',
  /** videos of the playlist, once YouTube has told them */
  ids: null as string[] | null,
  /** the first video may play: it is known to be official music, or nobody can tell */
  cleared: false,
  /** number of an error that may be about the video passed over or about the next one; 0 when there is none */
  doubt: 0
}

export function useMusic(
  game: GameId,
  settings: MusicSettings,
  onSave: (patch: Partial<MusicSettings>) => void
): { player: Player; media: PlayerMedia; audioRef: RefObject<HTMLAudioElement | null> } {
  /** the user wants music; the source may still be unable to play */
  const [on, setOnState] = useState(settings.enabled)
  const [held, setHeld] = useState(false)
  const [volume, setVolumeState] = useState(settings.volume)
  const [collapsed, setCollapsed] = useState(() => window.innerWidth <= NARROW)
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
  const official = OFFICIAL_PLAYLISTS[game] ?? NO_PLAYLISTS
  const personalId = settings.customPlaylists[game]
  const playlists = personalId
    ? [{ playlistId: personalId, channel: '', title: 'Your playlist' }]
    : official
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
  const playlistIndex = personalId ? 0 : (playlistAt[game] ?? 0)
  const playlist = source === 'youtube' ? playlists[playlistIndex] : undefined

  const key = track ? `local|${filesKey}` : playlist ? `youtube|${playlist.playlistId}` : ''
  const failure = failed && failed.key === key ? failed.message : null
  // A loaded video may go on from its buffer; a new one is not even tried.
  const offline = playlist !== undefined && !online && frameId !== playlist.playlistId
  const playing = on && !held && key !== '' && !failure && !offline
  // Remembered as a failure: when the connection is back, playback waits for Play.
  if (offline && on && !failure) setFailed({ key, message: MESSAGES.offline })

  // The frame appears with the first play of a playlist and stays, paused or not, until the source changes.
  const wantedFrame =
    playlist && !failure && (playing || frameId === playlist.playlistId)
      ? playlist.playlistId
      : null
  if (wantedFrame !== frameId) {
    setFrameId(wantedFrame)
    setVideo(NO_VIDEO)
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
    // Play, in the app or in the player of YouTube, comes before what silenced the music
    setHeld(false)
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
    const { reported } = run.current
    run.current.pausedAt = null
    setAttempt((a) => ended(a, reported))
    if (playing) setOn(false)
  })
  /** what is known about single videos; a personal playlist is played as it is */
  const facts = useRef(new Map<string, VideoFacts>(Object.entries(KNOWN_EXCLUDED)))
  /** videos with a final answer */
  const settled = useRef(new Set<string>())
  const isOut = (index: number): boolean => {
    const known = facts.current.get(run.current.ids[index])
    return !personalId && !!known && !!playlist && !isOfficialMusic(known, playlist)
  }
  /** first video to play after `from` in that direction, at last `from` itself; null when all are excluded */
  const nextPlayable = (from: number, step: number): number | null => {
    const count = run.current.ids.length
    if (!count) return Math.max(0, from + step)
    for (let i = 1; i <= count; i++) {
      const index = (((from + step * i) % count) + count) % count
      if (!isOut(index)) return index
    }
    return null
  }
  const dropDoubt = (): void => {
    run.current.doubt = 0
    setVideo((v) => (v.doubt ? { ...v, doubt: 0 } : v))
  }
  const setAttempt = (change: (a: Attempt | null) => Attempt | null): void =>
    setVideo((v) => {
      const attempt = change(v.attempt)
      return attempt === v.attempt ? v : { ...v, attempt }
    })
  /** From now on YouTube has a limited time to play `index`. */
  const expectSound = (index: number): void => {
    const r = run.current
    const attempt = begin(++r.attempts, index, r.reported, r.moving)
    setAttempt(() => attempt)
  }
  const playAt = (index: number | null): void => {
    dropDoubt()
    if (index === null) return fail(MESSAGES.excluded)
    Object.assign(run.current, { index, last: 0, played: 0, buffering: false, blocked: null })
    expectSound(index)
    command(frame, 'playVideoAt', index)
  }
  const passOver = (): void => {
    const r = run.current
    r.passed = r.index
    playAt(nextPlayable(r.index, r.step))
  }
  const skipFailed = (): void => {
    const r = run.current
    r.failures++
    const count = r.ids.filter((_, i) => !isOut(i)).length
    if (r.failures >= Math.min(count || MAX_FAILURES, MAX_FAILURES))
      return fail(personalId ? MESSAGES.personal : MESSAGES.blocked)
    playAt(nextPlayable(r.index, r.step))
  }
  /** The error is about the next one after all, unless that one still has time or the music is paused. */
  const onDoubt = useEffectEvent((held: number, deadline: number) => {
    const r = run.current
    if (r.doubt !== held) return
    if (!playing && !r.moving) return
    if (deadline === 0 && r.passed === null) return
    if (deadline === 1 && r.passed === null && r.buffering) return
    skipFailed()
  })
  const { doubt } = video
  // The time starts again after a pause.
  useEffect(() => {
    if (!doubt) return
    const timers = DOUBT.map((ms, i) => setTimeout(() => onDoubt(doubt, i), ms))
    return () => timers.forEach(clearTimeout)
  }, [doubt, playing])
  const onFrameEvent = useEffectEvent((e: FrameEvent) => {
    const r = run.current
    if (e.type === 'ready') {
      setVideo((v) => (v.phase === 'loading' ? { ...v, phase: 'ready' } : v))
    } else if (e.type === 'info') {
      const { time, duration, title, index, ids } = e.info
      if (ids?.length && ids.join() !== r.ids.join()) {
        r.ids = ids
        setVideo((v) => ({ ...v, ids }))
      }
      if (index !== undefined && index >= 0) {
        const before = r.reported
        r.reported = index
        if (index === r.passed) return
        // Moved inside YouTube: its own Previous goes on backwards too.
        if (index !== r.index && !r.moving)
          r.step = index === r.index - 1 && r.ids.length > 2 ? -1 : 1
        if (index !== r.index) {
          dropDoubt()
          r.blocked = null
        }
        if (index !== before) {
          Object.assign(r, { last: 0, played: 0 })
          r.unconfirmed = false
          // Otherwise YouTube moved by itself, or the sound so far was still that of the song before.
          const attempt = begin(++r.attempts, index, index, r.moving)
          setAttempt((a) => arrived(a, before) ?? attempt)
        }
        r.index = index
        r.passed = null
        if (isOut(index) && video.cleared && (playing || r.moving)) return passOver()
      }
      if (r.passed !== null) return
      if (title) setVideo((v) => (v.title === title ? v : { ...v, title }))
      if (time !== undefined || duration !== undefined) report(time, duration)
      if (time !== undefined && advance(r, time)) {
        Object.assign(r, { failures: 0, step: 1 })
        dropDoubt()
        setAttempt(() => null)
      }
    } else if (e.type === 'error') {
      if (!navigator.onLine) return fail(MESSAGES.offline)
      if (e.code === 153) return fail(MESSAGES.identity)
      // a playlist that cannot be opened fails without ever telling its videos
      if (personalId && !r.ids.length) return fail(MESSAGES.personal)
      if (r.passed !== null) {
        const held = ++r.held
        r.doubt = held
        setVideo((v) => ({ ...v, doubt: held }))
      } else if (playing || r.moving) skipFailed()
      else r.blocked = r.index
    } else if (e.state === STATE.playing) {
      Object.assign(r, { moving: false, buffering: false, blocked: null })
      if (r.passed === null) dropDoubt()
      const { reported } = r
      setAttempt((a) => ended(a, reported))
      const late = r.pausedAt !== null && Date.now() - r.pausedAt < LATE_PLAYING
      if (late) command(frame, 'pauseVideo')
      else setOn(true)
    } else {
      r.buffering = e.state === STATE.buffering
      const { reported } = r
      if (!(isPaused(e) && r.unconfirmed)) setAttempt((a) => answered(a, reported))
      if (e.state === STATE.ended && r.ids.length && r.index === r.ids.length - 1)
        playAt(nextPlayable(r.index, 1))
    }
  })

  // Shipped playlists: which videos are Shorts or by others, first the current one and those around it. Main
  // remembers the answers, so each video is asked for once, or again when main says so.
  const { ids, cleared } = video
  const onVerdict = useEffectEvent((asked: Set<string>) => {
    const r = run.current
    if (!cleared) {
      const first = isOut(r.index) ? nextPlayable(r.index, 1) : r.index
      const id = first === null ? null : r.ids[first]
      if (id === null || asked.has(id) || facts.current.has(id))
        setVideo((v) => ({ ...v, cleared: true }))
    } else if (isOut(r.index) && r.passed === null && (playing || r.moving)) passOver()
  })
  const checked = playlist && !personalId ? playlist.playlistId : null
  useEffect(() => {
    if (!ids || !checked) return
    let alive = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const near = [0, ...Array.from({ length: CHECK_AHEAD }, (_, i) => i + 1), -1]
    const nearest = (todo: Set<string>): string => {
      const at = (offset: number): string =>
        ids[(run.current.index + offset + ids.length) % ids.length]
      const close = near.map(at).find((id) => todo.has(id))
      return close ?? ids.map((_, i) => at(i)).find((id) => todo.has(id))!
    }
    const check = async (): Promise<void> => {
      const asked = new Set(ids.filter((id) => settled.current.has(id)))
      const todo = new Set(ids.filter((id) => !asked.has(id)))
      let wait = Infinity
      // what is known already is enough to start when the first video is among it
      onVerdict(asked)
      while (todo.size) {
        const id = nearest(todo)
        todo.delete(id)
        const answer: VideoAnswer = await window.hub
          .checkVideo(id)
          .catch(() => ({ facts: null, retryIn: CHECK_RETRY }))
        if (!alive) return
        if (answer.facts) facts.current.set(id, answer.facts)
        if (answer.retryIn === undefined) settled.current.add(id)
        else wait = Math.min(wait, answer.retryIn)
        asked.add(id)
        onVerdict(asked)
      }
      if (wait < Infinity) timer = setTimeout(() => void check(), Math.max(1000, wait))
    }
    void check()
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [ids, checked])
  useEffect(() => {
    if (!frame) return
    run.current = newRun()
    let pauseTimer: ReturnType<typeof setTimeout> | undefined
    const disconnect = connect(frame, (e) => {
      if (e.type === 'state') clearTimeout(pauseTimer)
      const old = isPaused(e) && run.current.unconfirmed
      onFrameEvent(e)
      if (e.type === 'state') run.current.unconfirmed = false
      if (isPaused(e) && !old) pauseTimer = setTimeout(() => pausedInFrame(), PAUSE_SETTLE)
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
  const mayStart = cleared || !!personalId
  useEffect(() => {
    if (!ready || mayStart) return
    const t = setTimeout(() => setVideo((v) => ({ ...v, cleared: true })), CHECK_TIMEOUT)
    return () => clearTimeout(t)
  }, [ready, mayStart])
  const resume = useEffectEvent(() => {
    const r = run.current
    if (isOut(r.index)) passOver()
    else if (r.blocked === r.index) skipFailed()
    else command(frame, 'playVideo')
  })
  useEffect(() => {
    if (!ready) return
    if (!playing) command(frame, 'pauseVideo')
    else if (mayStart) resume()
  }, [ready, frame, playing, mayStart])

  const { attempt } = video
  const waiting = attempt !== null && (playing || attempt.moving) && source === 'youtube'
  const onTimeUp = useEffectEvent((after: number) => {
    if (video.phase === 'loading') fail(MESSAGES.silent)
    else setAttempt((a) => timeUp(a, after))
  })
  useEffect(() => {
    if (!waiting) return
    const timers = [SILENT, SLOW].map((ms) => setTimeout(() => onTimeUp(ms), ms))
    return () => timers.forEach(clearTimeout)
  }, [waiting, frame, video.phase, attempt?.id])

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
    Object.assign(run.current, { failures: 0, pausedAt: null, last: 0, played: 0 })
    expectSound(run.current.index)
    setFailed(null)
    setOn(true)
  }
  const silence = (): void => {
    Object.assign(run.current, { moving: false, pausedAt: Date.now() })
    setAttempt(() => null)
  }
  const stop = (): void => {
    silence()
    setOn(false)
  }
  const hold = (value: boolean): void => {
    if (value ? !playing : !held) return
    if (value) silence()
    else {
      Object.assign(run.current, { pausedAt: null, last: 0, played: 0 })
      expectSound(run.current.index)
    }
    setHeld(value)
  }
  const move = (step: 1 | -1): void => {
    setFailed(null)
    if (source === 'local') return moveTrack(step)
    const r = run.current
    r.unconfirmed ||= r.pausedAt !== null
    Object.assign(r, {
      step,
      moving: true,
      failures: 0,
      pausedAt: null,
      last: 0,
      played: 0,
      buffering: false,
      blocked: null
    })
    dropDoubt()
    const beside = r.index + step
    // Right after one was passed over YouTube may still be on it, so its own "next" could end elsewhere.
    if (r.passed !== null || isOut(beside) || (r.ids.length && beside === r.ids.length))
      playAt(nextPlayable(r.index, step))
    else {
      // before the first song YouTube starts that one again
      expectSound(Math.max(0, beside))
      command(frame, step === 1 ? 'nextVideo' : 'previousVideo')
    }
  }

  const message =
    loaded && !source
      ? unreadable
        ? MESSAGES.unreadable
        : MESSAGES.none
      : ((failure === MESSAGES.offline && online ? null : failure) ??
        (waiting && attempt.late && !doubt ? MESSAGES.stalled : null))

  const channel = playlist?.channel ? `Official · ${playlist.channel}` : ''
  // The title says "Your playlist" too until YouTube has told the name of the video.
  const youtubeLabel = personalId && video.title ? 'Your playlist' : channel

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
    subtitle: track ? (GAMES.find((g) => g.id === game)?.name ?? '') : youtubeLabel,
    message,
    useOfficial:
      personalId && official.length && message && WAY_BACK.includes(message)
        ? () => onSave({ customPlaylists: { [game]: '' } })
        : undefined,
    playing,
    canSkip: source === 'local' || (source === 'youtube' && ready),
    toggle: () => (playing ? stop() : start()),
    hold,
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
    toggleCollapsed: () => setCollapsed(!collapsed)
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
        ? { key: frameId, src: embedUrl(playlist), title: `YouTube: ${playlist.title}` }
        : null,
    setFrame
  }
  return { player, media, audioRef }
}
