import { useId, useState, type CSSProperties } from 'react'
import type { MusicSource } from '../../../shared/music'
import type { PlayerPlace } from '../themes'
import { Chibi } from './Chibi'
import type { Player } from './useMusic'

// Pieces the player skins are built from: labelled native controls, looks in player.css and in the themes.

type P = { player: Player }

const PATHS = {
  play: 'M8 5v14l11-7z',
  pause: 'M7 5h4v14H7zM13 5h4v14h-4z',
  previous: 'M6 5h2.5v14H6zM19 5v14L9.5 12z',
  next: 'M15.5 5H18v14h-2.5zM5 5l9.5 7L5 19z',
  volume: 'M4 9v6h4l5 4V5L8 9zM15.5 8.5a5 5 0 0 1 0 7l1.4 1.4a7 7 0 0 0 0-9.8z',
  mute: 'M4 9v6h4l5 4V5L8 9zM16 9.5l5 5-1.2 1.2-5-5zM19.8 8.3 21 9.5l-5 5-1.2-1.2z',
  note: 'M9 4v10.3A3.5 3.5 0 1 0 11 17.5V8h7V4z',
  down: 'M5.5 8.5 12 15l6.5-6.5 1.5 1.5-8 8-8-8z',
  up: 'M5.5 15.5 12 9l6.5 6.5L20 14l-8-8-8 8z'
}
export function Icon({ name }: { name: keyof typeof PATHS }): React.JSX.Element {
  return (
    <svg className="player-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} fill="currentColor" />
    </svg>
  )
}

export function PlayButton({ player }: P): React.JSX.Element {
  const label = player.playing ? 'Pause' : 'Play'
  return (
    <button
      type="button"
      className="player-button player-play"
      aria-label={label}
      title={label}
      disabled={!player.source}
      onClick={player.toggle}
    >
      <Icon name={player.playing ? 'pause' : 'play'} />
    </button>
  )
}

/** Previous, play or pause, next. */
export function Transport({ player }: P): React.JSX.Element {
  const step = (
    label: string,
    icon: 'previous' | 'next',
    onClick: () => void
  ): React.JSX.Element => (
    <button
      type="button"
      className="player-button"
      aria-label={label}
      title={label}
      disabled={!player.canSkip}
      onClick={onClick}
    >
      <Icon name={icon} />
    </button>
  )
  return (
    <div className="player-transport">
      {step('Previous track', 'previous', player.previous)}
      <PlayButton player={player} />
      {step('Next track', 'next', player.next)}
    </div>
  )
}

function clock(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = String(seconds % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}

const fill = (value: number, max: number): CSSProperties =>
  ({ '--fill': `${max ? Math.min(100, (value / max) * 100) : 0}%` }) as CSSProperties

/** The bar with the character of the game walking on it, always at the end of what has been played. */
export function SeekSlider({ player }: P): React.JSX.Element {
  const { time, duration } = player
  /** where the person has just put it: the character goes there at once instead of walking */
  const [jump, setJump] = useState<number | null>(null)
  const at = duration ? Math.min(1, time / duration) : 0
  return (
    <span className="player-course">
      <input
        type="range"
        className="player-range player-seek"
        aria-label="Seek"
        aria-valuetext={`${clock(time)} of ${clock(duration)}`}
        min={0}
        max={duration || 1}
        value={Math.min(time, duration)}
        disabled={!duration}
        style={fill(time, duration)}
        onChange={(e) => {
          const to = Number(e.target.value)
          setJump(to)
          player.seek(to)
        }}
      />
      <span
        key={`${player.game} ${player.title}`}
        className="chibi-place"
        data-smooth={time !== jump}
        style={{ '--at': at } as CSSProperties}
      >
        <Chibi game={player.game} walking={player.playing} />
      </span>
    </span>
  )
}

export function Elapsed({ player }: P): React.JSX.Element {
  return <span className="player-time">{clock(player.time)}</span>
}
export function Total({ player }: P): React.JSX.Element {
  return <span className="player-time">{clock(player.duration)}</span>
}

export function Volume({ player }: P): React.JSX.Element {
  return (
    <span className="player-volume">
      <Icon name={player.volume ? 'volume' : 'mute'} />
      <input
        type="range"
        className="player-range"
        aria-label="Volume"
        aria-valuetext={`${player.volume}%`}
        min={0}
        max={100}
        value={player.volume}
        style={fill(player.volume, 100)}
        onChange={(e) => player.setVolume(Number(e.target.value))}
      />
    </span>
  )
}

/** Title over channel or game. The full text is in the tooltip, long titles are cut. */
export function TrackName({ player }: P): React.JSX.Element {
  return (
    <div className="player-name">
      <div className="player-title" title={player.title}>
        {player.title}
      </div>
      <div className="player-subtitle">{player.subtitle}</div>
    </div>
  )
}

const SOURCES: { id: MusicSource; label: string }[] = [
  { id: 'local', label: 'Local' },
  { id: 'youtube', label: 'YouTube' }
]

function OfficialButton({ player }: P): React.JSX.Element | null {
  if (!player.useOfficial) return null
  return (
    <button type="button" className="player-official" onClick={player.useOfficial}>
      Use the official playlist
    </button>
  )
}

/** Local / YouTube, why one of them cannot be picked, the playlists and what went wrong. */
export function SourceRow({ player }: P): React.JSX.Element {
  const reasonId = useId()
  const messageId = useId()
  const { source, reasons, playlists } = player
  // a reason that is already the message is not written twice
  const reason = SOURCES.flatMap((s) => reasons[s.id] ?? [])
    .filter((r) => r !== player.message)
    .join(' · ')
  const describedBy = (r?: string): string | undefined =>
    r && (r === player.message ? messageId : reasonId)
  return (
    <div className="player-sources">
      <div className="player-switch" role="group" aria-label="Music source">
        {SOURCES.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-pressed={source === s.id}
            disabled={!!reasons[s.id]}
            aria-describedby={describedBy(reasons[s.id])}
            title={reasons[s.id]}
            onClick={() => player.selectSource(s.id)}
          >
            {s.label}
          </button>
        ))}
      </div>
      {playlists.length > 1 && (
        <select
          className="player-select"
          aria-label="Playlist"
          value={player.playlistIndex}
          onChange={(e) => player.selectPlaylist(Number(e.target.value))}
        >
          {playlists.map((p, i) => (
            <option key={p.playlistId} value={i}>
              {p.title}
            </option>
          ))}
        </select>
      )}
      <p id={messageId} className="player-message" role="status">
        {player.message}
      </p>
      <OfficialButton player={player} />
      {reason && (
        <p id={reasonId} className="player-reason">
          {reason}
        </p>
      )}
    </div>
  )
}

export function FoldButton({ player }: P): React.JSX.Element {
  const label = player.collapsed ? 'Expand player' : 'Collapse player'
  return (
    <button
      type="button"
      className="player-button player-fold"
      aria-label={label}
      aria-expanded={!player.collapsed}
      title={label}
      onClick={player.toggleCollapsed}
    >
      <Icon name={player.collapsed ? 'up' : 'down'} />
    </button>
  )
}

/** Collapsed player, the same in every theme except for its colours and fonts. */
export function MiniPlayer({ player, place }: P & { place: PlayerPlace }): React.JSX.Element {
  // The column of games is too narrow for the button under the message: there it gets a row of its own.
  const narrow = place === 'sidebar'
  return (
    <div className="player-mini">
      <PlayButton player={player} />
      <div className="player-mini-text">
        <div
          className="player-title"
          role="status"
          data-message={player.message !== null}
          title={player.message ?? player.title}
        >
          {player.message ?? player.title}
        </div>
        {!narrow && <OfficialButton player={player} />}
      </div>
      <FoldButton player={player} />
      {narrow && <OfficialButton player={player} />}
    </div>
  )
}
