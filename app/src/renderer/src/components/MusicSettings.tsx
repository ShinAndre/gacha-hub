import { useEffect, useState } from 'react'
import type { GameId } from '../../../shared/types'
import type { MusicSettings as Saved } from '../../../main/settings'
import { setSettingsState } from '../store'
import { PlaylistSettings } from './PlaylistSettings'

/** Folder of the local tracks and the user's own playlists. When `dir` changes, the path shown is read again. */
export function MusicSettings({ game, music }: { game: GameId; music: Saved }): React.JSX.Element {
  const { dir } = music
  const [path, setPath] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    let alive = true
    void window.hub.getMusicDir().then((p) => {
      if (alive) setPath(p)
    })
    return () => {
      alive = false
    }
  }, [dir])
  const run = (action: () => Promise<void>, failure: string) => async (): Promise<void> => {
    setError('')
    await action().catch(() => setError(failure))
  }
  const change = run(
    async () => setSettingsState(await window.hub.chooseMusicDir()),
    'The music folder could not be changed.'
  )
  const open = run(() => window.hub.openMusicDir(), 'The music folder could not be opened.')
  return (
    <>
      <h3>Music</h3>
      <p>
        Folder for your own files, with one subfolder per game (mp3, flac, ogg, m4a, wav):{' '}
        <b>{path || 'none yet'}</b>
      </p>
      <div className="settings-actions">
        <button type="button" className="shell-button" onClick={() => void change()}>
          {path ? 'Change folder' : 'Choose a folder'}
        </button>
        {!window.phone && (
          <button type="button" className="shell-button" onClick={() => void open()}>
            Open folder
          </button>
        )}
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <PlaylistSettings game={game} saved={music.customPlaylists} />
    </>
  )
}
