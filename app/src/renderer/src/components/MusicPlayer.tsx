import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react'
import type { GameId } from '../../../shared/types'
import type { MusicSettings, Settings } from '../../../main/settings'
import { THEMES, type PlayerPlace, type Theme } from '../themes'
import { useMusic, type Player, type PlayerMedia } from './useMusic'
import { MiniPlayer } from './PlayerParts'

interface MusicContextValue {
  player: Player
  media: PlayerMedia
  skin: Theme['player']
}
const MusicContext = createContext<MusicContextValue | null>(null)

function useMusicContext(): MusicContextValue {
  const c = useContext(MusicContext)
  if (!c) throw new Error('outside MusicPlayer')
  return c
}

/**
 * Keeps the music going around the whole app: sound and video live outside the skins, so changing page, tab or
 * theme does not restart them. `children` hold the page, with <PlayerVideo> and the <PlayerSlot>s inside.
 */
export function MusicPlayer({
  game,
  settings,
  theme,
  onSave,
  children
}: {
  game: GameId
  settings: MusicSettings
  theme: Settings['theme']
  onSave: (patch: Partial<MusicSettings>) => void
  children: ReactNode
}): React.JSX.Element {
  const { player, media, audioRef } = useMusic(game, settings, onSave)
  return (
    <MusicContext value={{ player, media, skin: THEMES[theme].player }}>
      {media.audio && <audio ref={audioRef} {...media.audio} />}
      {children}
    </MusicContext>
  )
}

/** The YouTube video: visible while it plays, nothing drawn over it. */
export function PlayerVideo(): React.JSX.Element | null {
  const { player, media } = useMusicContext()
  const { video, setFrame } = media
  if (!video) return null
  const { key, src, title } = video
  return (
    <div className="player-video" hidden={player.collapsed}>
      <iframe
        key={key}
        ref={setFrame}
        src={src}
        title={title}
        allow="autoplay; encrypted-media; fullscreen"
        referrerPolicy="strict-origin-when-cross-origin"
      />
    </div>
  )
}

/** The controls, in the place the theme wants them. */
export function PlayerSlot({ slot }: { slot: PlayerPlace }): React.JSX.Element | null {
  const { skin } = useMusicContext()
  return skin.place === slot ? <Controls /> : null
}

function Controls(): React.JSX.Element {
  const { player, skin } = useMusicContext()
  const root = useRef<HTMLElement>(null)
  const was = useRef(player.collapsed)
  const pressed = useRef('.player-fold')
  const { collapsed } = player
  // The button that was pressed (fold, or Play in a collapsed YouTube player) is gone: focus moves to its
  // counterpart.
  useEffect(() => {
    if (was.current === collapsed) return
    was.current = collapsed
    root.current?.querySelector<HTMLElement>(pressed.current)?.focus()
  }, [collapsed])
  return (
    <section
      ref={root}
      className={`player player-${skin.place}`}
      data-collapsed={collapsed}
      aria-label="Music player"
      onClickCapture={(e) => {
        const play = (e.target as Element).closest('.player-play')
        pressed.current = play ? '.player-play' : '.player-fold'
      }}
    >
      {collapsed ? <MiniPlayer player={player} /> : <skin.Skin player={player} />}
    </section>
  )
}
