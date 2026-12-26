import { flushSync } from 'react-dom'

/** Longest wait for the pictures of the new view; the old one stays on screen meanwhile. */
const PICTURES = 150

const onScreen = (img: HTMLElement): boolean => {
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

/** Pictures that turn into one another: the one shown before the change, and the one shown after it. */
export interface Hero {
  from: () => HTMLElement | null | undefined
  to: () => HTMLElement | null | undefined
}
const HERO = 'figure'

/** Changes what the page shows with a short fade (see `page` in main.css), at once for who wants none. */
export function smoothly(change: () => void, hero?: Hero): void {
  if (
    !('startViewTransition' in document) ||
    document.documentElement.hasAttribute('data-no-fade') ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
    return change()
  let named: HTMLElement | null | undefined
  const name = (e: HTMLElement | null | undefined): void => {
    if (named) named.style.viewTransitionName = ''
    named = e && onScreen(e) ? e : null
    if (named) named.style.viewTransitionName = HERO
  }
  // one name for one picture: an earlier change may not be over yet
  for (const e of document.querySelectorAll<HTMLElement>('main [style*="view-transition-name"]'))
    e.style.viewTransitionName = ''
  name(hero?.from())
  const { ready, finished, updateCallbackDone } = document.startViewTransition(async () => {
    flushSync(change)
    await picturesOnScreen()
    // alone it would fly in from nowhere
    name(named ? hero?.to() : null)
  })
  // cut short by the next one, or by a hidden window: the change itself is there
  for (const end of [ready, updateCallbackDone]) end.catch(() => undefined)
  finished.catch(() => undefined).finally(() => name(null))
}
