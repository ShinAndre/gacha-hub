// In place of src/main/music.ts: the folder is one the person has given access to (Music.java).
import { GAMES } from '../../shared/games'
import type { LocalTrack } from '../../shared/music'
import type { GameId } from '../../shared/types'
import { native } from '../native'

/** `picked`: a folder has been chosen; there is no usual one. */
export async function listLocalTracks(
  _dir: string,
  game: GameId,
  picked = false
): Promise<LocalTrack[]> {
  if (!picked) return []
  const names = await native('tracks', game)
  if (!names) throw new Error('the music folder cannot be read')
  return names
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' }))
    .map((n) => ({
      title: n.replace(/\.[^.]+$/, ''),
      url: `/_music?path=${encodeURIComponent(`${game}/${n}`)}`
    }))
}

export const ensureGameFolders = (): Promise<void> =>
  native(
    'makeFolders',
    GAMES.map((g) => g.id)
  )
