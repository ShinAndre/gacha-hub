import { useEffect, useRef, useState } from 'react'
import { playIntro } from './playIntro'
import './intro.css'

/** The animation the app opens with, over the page that is loading. A click or a key ends it. */
export function Intro({ voice = false }: { voice?: boolean }): React.JSX.Element | null {
  const [over, setOver] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => playIntro(root.current!, () => setOver(true), voice), [voice])
  if (over) return null
  return <div ref={root} className="intro" aria-hidden="true" />
}
