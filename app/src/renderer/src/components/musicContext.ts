import { createContext, useContext, type RefObject } from 'react'
import type { Theme } from '../themes'
import type { Player, PlayerMedia } from './useMusic'

interface MusicContextValue {
  player: Player
  media: PlayerMedia
  skin: Theme['player']
  /** fold or play, when it was the last button pressed in the player */
  pressedRef: RefObject<string | null>
  /** "Use the official playlist" was pressed or has the focus, or had it when it went away */
  officialRef: RefObject<boolean>
}
export const MusicContext = createContext<MusicContextValue | null>(null)

export function useMusicContext(): MusicContextValue {
  const c = useContext(MusicContext)
  if (!c) throw new Error('outside MusicPlayer')
  return c
}

/** Pauses the music, when something else is going to be heard. */
export function usePauseMusic(): () => void {
  const player = useContext(MusicContext)?.player
  return () => {
    if (player?.playing) player.toggle()
  }
}
