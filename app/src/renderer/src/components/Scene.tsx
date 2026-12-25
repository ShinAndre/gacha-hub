import { useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import type { AnimatedTheme } from '../../../shared/game-themes'
import { play, type Playing } from '../scenes/play'
import './scene.css'

const LESS_MOTION = '(prefers-reduced-motion: reduce)'
const onLessMotion = (cb: () => void): (() => void) => {
  const query = window.matchMedia(LESS_MOTION)
  query.addEventListener('change', cb)
  return () => query.removeEventListener('change', cb)
}

/** What moves behind the pages in an animated theme, and what covers them for a moment when `place` changes. */
export function Scene({
  theme,
  light,
  still,
  quiet,
  place
}: {
  theme: AnimatedTheme
  light: boolean
  /** nothing moves: one picture of the scene */
  still: boolean
  /** a page to read is above it */
  quiet: boolean
  /** the page on screen */
  place: string
}): React.JSX.Element {
  const back = useRef<HTMLCanvasElement>(null)
  const front = useRef<HTMLCanvasElement>(null)
  const playing = useRef<Playing | null>(null)
  const seen = useRef('')
  const stops =
    useSyncExternalStore(onLessMotion, () => window.matchMedia(LESS_MOTION).matches) || still
  useLayoutEffect(() => {
    playing.current = play(back.current!, front.current!, { theme, light, still: stops })
    return () => playing.current?.stop()
  }, [theme, light, stops])
  useLayoutEffect(() => {
    playing.current?.quiet(quiet)
  }, [quiet, theme, light, stops])
  const shown = `${theme}/${place}`
  useLayoutEffect(() => {
    // not for the page the app opens with
    if (seen.current && seen.current !== shown) playing.current?.change()
    seen.current = shown
  }, [shown])
  return (
    <>
      <canvas ref={back} className="scene" aria-hidden="true" />
      <canvas ref={front} className="scene-change" aria-hidden="true" />
    </>
  )
}
