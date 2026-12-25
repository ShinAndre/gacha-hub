/** Where the mouse is, from -1 to 1 in each direction, reached a little at a time. */
export interface Look {
  x: number
  y: number
}

/** What a scene is drawn on. */
export interface Stage {
  c: CanvasRenderingContext2D
  w: number
  h: number
  light: boolean
  /** the mark of the game of the theme, once it is loaded */
  emblem: HTMLImageElement
  /** changes under the scene: what is near moves more than what is far */
  look: Look
}

/** The background of an animated theme. */
export interface SceneLook {
  /** prepares the scene for a size; the function it gives draws the moment `s` (seconds) */
  make: (stage: Stage) => (s: number) => void
  /** what covers the page for a moment when it changes, `k` going from 0 to 1 */
  change: (stage: Omit<Stage, 'emblem' | 'look'>, k: number) => void
  /** how long that lasts, in ms */
  ms: number
}
