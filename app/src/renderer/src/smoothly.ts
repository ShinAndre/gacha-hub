import { flushSync } from 'react-dom'

/** Longest wait for the pictures of the new view; the old one stays on screen meanwhile. */
const PICTURES = 150

const onScreen = (img: HTMLImageElement): boolean => {
  const { top, bottom, width } = img.getBoundingClientRect()
  return width > 0 && bottom > 0 && top < window.innerHeight
}

async function picturesOnScreen(): Promise<void> {
  const pictures = [...document.querySelectorAll<HTMLImageElement>('main img')].filter(onScreen)
  await Promise.race([
    Promise.allSettled(pictures.map((img) => img.decode())),
    new Promise((done) => setTimeout(done, PICTURES))
  ])
}

/** Changes what the page shows with a short fade (see `page` in main.css), at once for who wants less motion. */
export function smoothly(change: () => void): void {
  if (
    !('startViewTransition' in document) ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
    return change()
  const { ready, finished, updateCallbackDone } = document.startViewTransition(async () => {
    flushSync(change)
    await picturesOnScreen()
  })
  // cut short by the next one, or by a hidden window: the change itself is there
  for (const end of [ready, finished, updateCallbackDone]) end.catch(() => undefined)
}
