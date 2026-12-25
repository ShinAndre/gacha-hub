import { useEffect, useEffectEvent, useRef, type ReactNode } from 'react'
import type { GameId } from '../../../shared/types'
import type { MusicSettings, Settings } from '../../../main/settings'
import { THEMES, type PlayerPlace } from '../themes'
import { useMusic, type Player } from './useMusic'
import { MusicContext, useMusicContext } from './musicContext'
import { MiniPlayer } from './PlayerParts'
import { useNarrow } from '../useNarrow'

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
  useBackground(player)
  return (
    <MusicContext value={{ player, media, skin: THEMES[theme].player, pressedRef, officialRef }}>
      {media.audio && <audio ref={audioRef} {...media.audio} />}
      {children}
    </MusicContext>
  )
}

/** On a phone, with the app in the background: YouTube wants its video seen, so it waits; the person's own files go on. */
function useBackground({ source, playing, title, hold, toggle }: Player): void {
  const youtube = source === 'youtube'
  const onHidden = useEffectEvent(() => {
    if (youtube || !document.hidden) hold(document.hidden)
  })
  const own = source === 'local' && playing ? title : null
  const pause = useEffectEvent(() => {
    if (own !== null) toggle()
  })
  useEffect(() => {
    if (!window.phone) return
    window.phone.pause = () => pause()
    const changed = (): void => onHidden()
    document.addEventListener('visibilitychange', changed)
    return () => document.removeEventListener('visibilitychange', changed)
  }, [])
  useEffect(() => {
    window.phone?.keepPlaying(own)
  }, [own])
}

/** The YouTube video: always visible, also with the controls collapsed, and nothing drawn over it. */
export function PlayerVideo(): React.JSX.Element | null {
  const { media, player } = useMusicContext()
  const { video, setFrame } = media
  if (!video) return null
  const { key, src, title } = video
  return (
    // a narrow window hides it while nothing plays
    <div className="player-video" data-resting={player.playing ? undefined : ''}>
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
  const narrow = useNarrow()
  if (narrow) return slot === 'bottom' ? <Controls place="bottom" /> : null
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
