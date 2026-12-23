import type { ReactNode } from 'react'
import type { KeptScroll as Kept } from '../themes/types'
import { useKeptScroll } from './themeHooks'

/** A list that opens the page as far down as it was left; see useKeptScroll. Remount (key) per game. */
export function KeptScroll({
  children,
  ...place
}: {
  ready: boolean
  kept?: Kept
  onKeep: (scroll: Kept) => void
  text: string
  children: ReactNode
}): React.JSX.Element {
  const root = useKeptScroll(place)
  // no box of its own: the list stays laid out by the page
  return (
    <div ref={root} style={{ display: 'contents' }}>
      {children}
    </div>
  )
}
