/** What a scene is drawn on. */
export interface Stage {
  c: CanvasRenderingContext2D
  w: number
  h: number
  light: boolean
  /** the mark of the game of the theme, once it is loaded */
  emblem: HTMLImageElement
}

/** The background of an animated theme. */
export interface SceneLook {
  /** prepares the scene for a size; the function it gives draws the moment `s` (seconds) */
  make: (stage: Stage) => (s: number) => void
  /** what covers the page for a moment when it changes, `k` going from 0 to 1 */
  change: (stage: Omit<Stage, 'emblem'>, k: number) => void
  /** how long that lasts, in ms */
  ms: number
}
