import { createContext, useContext, useEffect, useRef, type ReactNode, type RefObject } from 'react'
import type { GameId } from '../../../shared/types'
import type { MusicSettings, Settings } from '../../../main/settings'
import { THEMES, type PlayerPlace, type Theme } from '../themes'
import { useMusic, type Player, type PlayerMedia } from './useMusic'
import { MiniPlayer } from './PlayerParts'

interface MusicContextValue {
  player: Player
  media: PlayerMedia
  skin: Theme['player']
  /** fold or play, when it was the last button pressed in the player */
  pressedRef: RefObject<string | null>
  /** "Use the official playlist" was pressed or has the focus, or had it when it went away */
  officialRef: RefObject<boolean>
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
  const pressedRef = useRef<string | null>(null)
  const officialRef = useRef(false)
  return (
    <MusicContext value={{ player, media, skin: THEMES[theme].player, pressedRef, officialRef }}>
      {media.audio && <audio ref={audioRef} {...media.audio} />}
      {children}
    </MusicContext>
  )
}

/** The YouTube video: always visible, also with the controls collapsed, and nothing drawn over it. */
export function PlayerVideo(): React.JSX.Element | null {
  const { video, setFrame } = useMusicContext().media
  if (!video) return null
  const { key, src, title } = video
  return (
    <div className="player-video">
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

/** The controls, in the place the theme wants them; collapsed they stay next to the video, if there is one. */
export function PlayerSlot({ slot }: { slot: PlayerPlace }): React.JSX.Element | null {
  const { player, media, skin } = useMusicContext()
  const place = player.collapsed && media.video ? 'sidebar' : skin.place
  return place === slot ? <Controls place={place} /> : null
}

function Controls({ place }: { place: PlayerPlace }): React.JSX.Element {
  const { player, skin, pressedRef, officialRef } = useMusicContext()
  const root = useRef<HTMLElement>(null)
  const { collapsed } = player
  const wayBack = !!player.useOfficial
  // Folding, or a video that appears while collapsed, replaces the button that was pressed: focus moves to its
  // counterpart. It runs on mounting too, because the controls may have changed place.
  useEffect(() => {
    if (pressedRef.current && document.activeElement === document.body)
      root.current?.querySelector<HTMLElement>(pressedRef.current)?.focus()
  }, [collapsed, pressedRef])
  // The same for the way back to the official playlist, which goes away by itself too.
  useEffect(() => {
    if (!officialRef.current || document.activeElement !== document.body) return
    const find = (name: string): HTMLElement | null | undefined =>
      root.current?.querySelector<HTMLElement>(name)
    officialRef.current = false
    ;(find('.player-official') ?? find('.player-play'))?.focus()
  }, [wayBack, officialRef])
  return (
    <section
      ref={root}
      className={`player player-${place}`}
      data-collapsed={collapsed}
      aria-label="Music player"
      onClickCapture={(e) => {
        const button = (e.target as Element).closest('.player-play, .player-fold')
        if ((e.target as Element).matches('.player-official')) officialRef.current = true
        pressedRef.current =
          button && (button.matches('.player-play') ? '.player-play' : '.player-fold')
      }}
      onFocus={(e) => {
        officialRef.current = e.target.matches('.player-official')
      }}
      // Not called for a button that is removed. When the whole window loses the focus, the button keeps it.
      onBlur={(e) => {
        if (document.activeElement !== e.target) officialRef.current = false
      }}
    >
      {collapsed ? <MiniPlayer player={player} place={place} /> : <skin.Skin player={player} />}
    </section>
  )
}
