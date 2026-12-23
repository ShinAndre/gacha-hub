import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import type { Build, BuildVariant, Character, SourceState, TierList } from '../../../shared/types'
import { buildVariants } from '../../../shared/builds'
import { portraitUrl } from '../../../shared/portrait'
import { toImgUrl } from '../../../shared/imgUrl'
import { elementColor, elementName, onElementColor, pathName } from '../../../shared/elements'
import { disagreementNotes, tierRows, unratedCharacters } from '../../../shared/tiers'

// Logic shared by the theme views; each theme only adds its own markup and styles.

/** Copy for fields the source does not give. */
export const MISSING = 'not listed by the source'

/** Element colour (--el) and the readable text colour on top of it (--on-el). */
export function elementStyle(element: string | undefined): CSSProperties {
  return { '--el': elementColor(element), '--on-el': onElementColor(element) } as CSSProperties
}

/** In-game path and element names, leaving out what the source does not give. */
export function characterTraits(c: Character): string[] {
  return [c.path ? pathName(c.path, c.game) : '', c.element ? elementName(c.element, c.game) : ''].filter(Boolean)
}

/** Accessible name of a character in a list. */
export const cardLabel = (name: string, owned: boolean, note?: string, rankedAs: string[] = []): string =>
  [name, ...rankedAs, owned ? '' : 'not owned', note].filter(Boolean).join(', ')

/** Big portrait URL that falls back to `art` once the portrait fails to load. Remount (key) per character. */
export function usePortrait(character: Character): { src: string; onError: () => void } {
  const [failed, setFailed] = useState(false)
  return { src: toImgUrl(failed ? character.art : portraitUrl(character)), onError: () => setFailed(true) }
}

/**
 * Ref for the name (tabIndex -1) of the open character. It takes the focus and the page starts from the top,
 * also when the grid was scrolled down. Remount (key) per character.
 */
export function useOpenedHeading(): RefObject<HTMLHeadingElement | null> {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
    const main = heading.current?.closest('main')
    if (main) main.scrollTop = 0
  }, [])
  return heading
}

/** Selected build variant; the first by default. Old caches without variants give one variant. Remount (key) per character. */
export function useBuildVariant(build: Build): {
  variants: BuildVariant[]
  variant: BuildVariant
  selected: number
  select: (i: number) => void
} {
  const [sel, setSel] = useState(0)
  const variants = buildVariants(build)
  const selected = Math.min(sel, variants.length - 1)
  return { variants, variant: variants[selected], selected, select: setSel }
}

/** Source / mode switch, rows with "Other", disagreement notes and unrated characters. */
// The return type is the list of what the tier view needs.
// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
export function useTierView(tiers: TierList[], sources: SourceState[] | undefined, characters: Character[]) {
  const [src, setSrc] = useState(0)
  const [mode, setMode] = useState(0)
  if (tiers.length === 0) return null
  const sourceIndex = Math.min(src, tiers.length - 1)
  const list = tiers[sourceIndex]
  const modeIndex = Math.min(mode, list.modes.length - 1)
  const current = list.modes[modeIndex]
  return {
    list,
    sourceIndex,
    modeIndex,
    mode: current,
    rows: current ? tierRows(current) : [],
    byId: new Map(characters.map((c) => [c.id, c])),
    noteFor: disagreementNotes(tiers, sourceIndex),
    unrated: unratedCharacters(characters, tiers),
    state: sources?.[sourceIndex],
    selectSource: (i: number) => {
      setSrc(i)
      setMode(0)
    },
    selectMode: setMode
  }
}
