import { useId, useRef, useState } from 'react'
import { GAMES } from '../../../shared/games'
import { OFFICIAL_PLAYLISTS, parsePlaylist } from '../../../shared/music'
import type { GameId } from '../../../shared/types'
import type { MusicSettings } from '../../../main/settings'
import { updateSettings } from '../store'

/** The user's own YouTube playlist, one field per game, the current game first. */
export function PlaylistSettings({
  game,
  saved
}: {
  game: GameId
  saved: MusicSettings['customPlaylists']
}): React.JSX.Element {
  const games = [...GAMES].sort((a, b) => Number(b.id === game) - Number(a.id === game))
  return (
    <>
      <p>
        Your YouTube playlist: paste a link or an id to listen to it instead of the official one. It
        must be public or unlisted, and everything in it is played. Saving one also switches that
        game to YouTube.
      </p>
      {games.map((g) => (
        <PlaylistField key={g.id} id={g.id} name={g.name} saved={saved[g.id] ?? ''} />
      ))}
    </>
  )
}

function PlaylistField({
  id,
  name,
  saved
}: {
  id: GameId
  name: string
  saved: string
}): React.JSX.Element {
  const inputId = useId()
  const errorId = useId()
  const [text, setText] = useState(saved)
  const [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const [shown, setShown] = useState(saved)
  // changed here or in the player
  if (shown !== saved) {
    setShown(saved)
    setText(saved)
  }
  const save = async (): Promise<void> => {
    const parsed = parsePlaylist(text)
    if ('error' in parsed) return setError(parsed.error)
    setError('')
    setText(parsed.id)
    // Who sets a playlist wants to hear it, also in a game that has local files.
    await updateSettings({
      music: { customPlaylists: { [id]: parsed.id }, source: { [id]: 'youtube' as const } }
    })
  }
  const remove = async (): Promise<void> => {
    setError('')
    // the button that was pressed goes away
    if (await updateSettings({ music: { customPlaylists: { [id]: '' } } })) input.current?.focus()
  }
  const official = !!OFFICIAL_PLAYLISTS[id]?.length
  return (
    <form
      className="playlist-field"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <label htmlFor={inputId}>
        <b>{name}</b>
      </label>
      <input
        ref={input}
        id={inputId}
        type="text"
        aria-label={`Your YouTube playlist for ${name}`}
        placeholder="https://www.youtube.com/playlist?list=…"
        spellCheck={false}
        value={text}
        aria-invalid={!!error}
        aria-describedby={error ? errorId : undefined}
        onChange={(e) => {
          setText(e.target.value)
          setError('')
        }}
      />
      <button type="submit" className="shell-button">
        Save
      </button>
      {saved && (
        <button type="button" className="shell-button" onClick={() => void remove()}>
          {official ? 'Use the official playlist' : 'Remove'}
        </button>
      )}
      <span className="playlist-state" role="status">
        {text !== saved
          ? ''
          : saved
            ? 'Saved'
            : official
              ? 'Official playlist'
              : 'No official playlist'}
      </span>
      {error && (
        <p id={errorId} className="form-error" role="alert">
          {error}
        </p>
      )}
    </form>
  )
}
