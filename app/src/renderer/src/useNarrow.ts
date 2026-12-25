import { useSyncExternalStore } from 'react'

/** The window on a phone; on Windows it cannot be made this small. The same width is in narrow.css. */
export const NARROW = 700
const query = (): MediaQueryList | undefined => window.matchMedia?.(`(max-width: ${NARROW}px)`)

function subscribe(changed: () => void): () => void {
  const q = query()
  q?.addEventListener?.('change', changed)
  return () => q?.removeEventListener?.('change', changed)
}

export const useNarrow = (): boolean =>
  useSyncExternalStore(subscribe, () => window.innerWidth <= NARROW)
