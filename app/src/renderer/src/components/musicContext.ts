import {
  createContext,
  useContext,
  useEffect,
  useEffectEvent,
  useState,
  type RefObject
} from 'react'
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

/** No music while something else is heard. */
export function useSilence(active: boolean): void {
  const player = useContext(MusicContext)?.player
  const hold = useEffectEvent((on: boolean) => player?.hold(on))
  useEffect(() => {
    if (!active) return
    hold(true)
    return () => hold(false)
  }, [active])
}

/** No music while the video guides are open over the game, in a window of their own. */
export function GuideSilence(): null {
  const [open, setOpen] = useState(false)
  useEffect(() => window.overlay?.onGuide((state) => setOpen(state === 'open')), [])
  useSilence(open)
  return null
}
