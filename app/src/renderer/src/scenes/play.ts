import type { AnimatedTheme } from '../../../shared/game-themes'
import { GAME_THEMES } from '../../../shared/game-themes'
import { LIGHT_BACKGROUND, THEME_BACKGROUND } from '../../../shared/theme-background'
import { GAME_EMBLEMS } from '../components/gameIcons'
import { chaos } from './chaos'
import { endfield } from './endfield'
import { linear } from './draw'
import { eridu } from './eridu'
import { express } from './express'
import { mephisto } from './mephisto'
import { rhodes } from './rhodes'
import { silver } from './silver'
import type { SceneLook } from './types'

const SCENES: Record<AnimatedTheme, SceneLook> = {
  express,
  eridu,
  rhodes,
  endfield,
  mephisto,
  silver,
  chaos
}

/** 30 pictures a second are enough for a background. */
const FRAME = 1000 / 30 - 3
/** The moment shown when nothing moves, and how often it is drawn again: one of the scenes has a clock. */
const STILL = 1.6
const STILL_AGAIN = 20_000

/**
 * How much of the scene the page hides at its left, in the middle and at its right, in hexadecimal: the text stays
 * readable. The strips of New Eridu have words of their own, which must not be read among those of the page.
 */
const veilOf = (theme: AnimatedTheme, quiet: boolean): [string, string, string] => {
  if (theme === 'eridu') return quiet ? ['fa', 'f0', 'd4'] : ['fa', 'dc', '66']
  return quiet ? ['f0', 'dc', 'b8'] : ['d8', '8c', '3c']
}

export interface Playing {
  /** a page that is read is above the scene, or not any more */
  quiet: (on: boolean) => void
  /** the page has changed */
  change: () => void
  stop: () => void
}

/** Draws the scene of a theme on `back`, and what covers a change of page on `front`, until it is stopped. */
export function play(
  back: HTMLCanvasElement,
  front: HTMLCanvasElement,
  { theme, light, still }: { theme: AnimatedTheme; light: boolean; still: boolean }
): Playing | null {
  const [c, f] = [back.getContext('2d', { alpha: false }), front.getContext('2d')]
  if (!c || !f) return null
  const scene = SCENES[theme]
  const colour = (light ? LIGHT_BACKGROUND : THEME_BACKGROUND)[theme]
  const game = (Object.keys(GAME_THEMES) as (keyof typeof GAME_THEMES)[]).find(
    (g) => GAME_THEMES[g] === theme
  )!
  const emblem = new Image()
  let [w, h, hidden] = [0, 0, false]
  let picture: ((s: number) => void) | null = null
  let veil: CanvasGradient | null = null
  let [last, frame, changedAt] = [0, 0, -1]
  /** the page has just changed: its cover starts with the next picture, which may take a moment to come */
  let changed = false
  const start = performance.now()

  const draw = (s: number): void => {
    if (!picture || !veil) return
    c.save()
    picture(s)
    c.restore()
    c.fillStyle = veil
    c.fillRect(0, 0, w, h)
  }
  const drawNow = (): void => draw(still ? STILL : (performance.now() - start) / 1000 + STILL)
  const setVeil = (): void => {
    const [left, middle, right] = veilOf(theme, hidden)
    veil = linear(
      c,
      [0, 0, w, 0],
      [
        [0, colour + left],
        [theme === 'eridu' ? 0.38 : 0.55, colour + middle],
        [1, colour + right]
      ]
    )
  }
  const resize = (): void => {
    const { width, height } = back.getBoundingClientRect()
    const [nw, nh] = [Math.round(width), Math.round(height)]
    if (!nw || !nh || (nw === w && nh === h)) return
    ;[w, h] = [nw, nh]
    for (const canvas of [back, front]) [canvas.width, canvas.height] = [w, h]
    picture = scene.make({ c, w, h, light, emblem })
    setVeil()
    drawNow()
  }
  const cover = (at: number): void => {
    if (changed) [changedAt, changed] = [at, false]
    if (changedAt < 0) return
    const k = Math.max(0, (at - changedAt) / scene.ms)
    f.clearRect(0, 0, w, h)
    if (k >= 1) {
      changedAt = -1
      return
    }
    f.save()
    scene.change({ c: f, w, h, light }, k)
    f.restore()
  }
  const loop = (at: number): void => {
    frame = requestAnimationFrame(loop)
    cover(at)
    if (at - last < FRAME) return
    last = at
    drawNow()
  }

  const watch = new ResizeObserver(resize)
  watch.observe(back)
  resize()
  // the mark and the letters of a scene may come after its first picture
  emblem.onload = drawNow
  emblem.src = GAME_EMBLEMS[game]
  let stopped = false
  void Promise.all(
    ["italic 800 20px 'Kanit'", "20px 'Bebas Neue'"].map((font) => document.fonts.load(font))
  ).then(
    () => !stopped && drawNow(),
    () => undefined // drawn in another font
  )
  // a hidden window asks for no frames: the scene stops with it
  const again = still ? setInterval(drawNow, STILL_AGAIN) : undefined
  if (!still) frame = requestAnimationFrame(loop)

  return {
    quiet: (on) => {
      if (on === hidden) return
      hidden = on
      setVeil()
      drawNow()
    },
    change: () => {
      if (still) return
      changed = true
      cover(performance.now())
      changed = true
    },
    stop: () => {
      stopped = true
      watch.disconnect()
      cancelAnimationFrame(frame)
      clearInterval(again)
      emblem.onload = null
      f.clearRect(0, 0, w, h)
    }
  }
}
