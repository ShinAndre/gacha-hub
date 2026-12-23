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

type Listen = (event: never, listener: () => void) => unknown
interface Win {
  on: Listen
  once: Listen
  getBounds: () => Electron.Rectangle
  setMinimumSize: (width: number, height: number) => void
}
interface Screens {
  on: Listen
  removeListener: Listen
  getDisplayMatching: (bounds: Electron.Rectangle) => {
    workArea: { width: number; height: number }
  }
}

/** Keeps the smallest size right for the screen the window is on: moved to another one, or its scale changed. */
export function followDisplay(win: Win, screen: Screens): void {
  const update = (): void => {
    const { minWidth, minHeight } = windowSize(screen.getDisplayMatching(win.getBounds()).workArea)
    win.setMinimumSize(minWidth, minHeight)
  }
  win.on('moved' as never, update)
  screen.on('display-metrics-changed' as never, update)
  win.once('closed' as never, () =>
    screen.removeListener('display-metrics-changed' as never, update)
  )
}
