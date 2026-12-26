import { useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import type { AnimatedTheme } from '../../../shared/game-themes'
import type { Settings } from '../../../main/settings'
import { play, type Playing } from '../scenes/play'
import './scene.css'

const LESS_MOTION = '(prefers-reduced-motion: reduce)'
const onLessMotion = (cb: () => void): (() => void) => {
  const query = window.matchMedia(LESS_MOTION)
  query.addEventListener('change', cb)
  return () => query.removeEventListener('change', cb)
}

/** What moves behind the pages in an animated theme, and what covers them for a moment when the page changes. */
export function Scene({
  theme,
  light,
  still,
  quiet,
  effect,
  game,
  place
}: {
  theme: AnimatedTheme
  light: boolean
  /** nothing moves: one picture of the scene */
  still: boolean
  /** a page to read is above it */
  quiet: boolean
  /** which changes are covered */
  effect: Settings['pageEffect']
  game: string
  /** the page on screen */
  place: string
}): React.JSX.Element {
  const back = useRef<HTMLCanvasElement>(null)
  const front = useRef<HTMLCanvasElement>(null)
  const playing = useRef<Playing | null>(null)
  const seen = useRef({ effect, shown: '' })
  const stops =
    useSyncExternalStore(onLessMotion, () => window.matchMedia(LESS_MOTION).matches) || still
  useLayoutEffect(() => {
    playing.current = play(back.current!, front.current!, { theme, light, still: stops })
    return () => playing.current?.stop()
  }, [theme, light, stops])
  useLayoutEffect(() => {
    playing.current?.quiet(quiet)
  }, [quiet, theme, light, stops])
  const shown = `${theme}/${effect === 'always' ? place : game}`
  useLayoutEffect(() => {
    // not for the page the app opens with
    const { effect: before, shown: last } = seen.current
    // nor for the choice itself, made in the settings
    if (last && last !== shown && before === effect && effect !== 'never') playing.current?.change()
    seen.current = { effect, shown }
  }, [shown, effect])
  return (
    <>
      <canvas ref={back} className="scene" aria-hidden="true" />
      <canvas ref={front} className="scene-change" aria-hidden="true" />
    </>
  )
}
