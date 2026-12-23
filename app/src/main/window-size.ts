/** Room for the three-column views of every theme with the player open. */
const FIRST = { width: 1280, height: 820 }
/**
 * Checked with all six themes. Narrower, the player leaves the window (Tactical, about 640); lower, the
 * controls under the video do not fit: the page gets about 480 px of this height.
 */
const SMALLEST = { width: 800, height: 520 }

export interface WindowSize {
  width: number
  height: number
  minWidth: number
  minHeight: number
}

/** Size of the window when it opens, never larger than the part of the screen the taskbar leaves free. */
export function windowSize(free: { width: number; height: number }): WindowSize {
  return {
    width: Math.min(FIRST.width, free.width),
    height: Math.min(FIRST.height, free.height),
    minWidth: Math.min(SMALLEST.width, free.width),
    minHeight: Math.min(SMALLEST.height, free.height)
  }
}
