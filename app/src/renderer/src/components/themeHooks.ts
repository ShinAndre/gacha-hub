import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
  type SyntheticEvent
} from 'react'
import { isAddedId } from '../../../shared/added-id'
import type { Build, BuildVariant, Character, SourceState, TierList } from '../../../shared/types'
import { buildVariants } from '../../../shared/builds'
import { pictureCrop, portraitUrl } from '../../../shared/portrait'
import { toImgUrl } from '../../../shared/imgUrl'
import { elementColor, elementName, onElementColor, pathName } from '../../../shared/elements'
import { compareTiers } from '../../../shared/compare'
import { disagreementNotes, tierRows, unratedCharacters } from '../../../shared/tiers'
import type { KeptScroll, KeptView } from '../themes/types'

// Logic shared by the theme views; each theme only adds its own markup and styles.

/** Copy for fields the source does not give. */
export const MISSING = 'not listed by the source'

/** Element colour (--el) and the readable text colour on top of it (--on-el). */
export function elementStyle(element: string | undefined): CSSProperties {
  return { '--el': elementColor(element), '--on-el': onElementColor(element) } as CSSProperties
}

/** In-game path and element names, leaving out what the source does not give. */
export function characterTraits(c: Character): string[] {
  return [
    c.path ? pathName(c.path, c.game) : '',
    c.element ? elementName(c.element, c.game) : ''
  ].filter(Boolean)
}

/** Accessible name of a character in a list. */
export const cardLabel = (
  name: string,
  owned: boolean,
  note?: string,
  rankedAs: string[] = []
): string => [name, ...rankedAs, owned ? '' : 'not owned', note].filter(Boolean).join(', ')

/** Attributes of the big portrait, which falls back to `art` once it fails to load. Remount (key) per character. */
export function usePortrait(character: Character): {
  src: string
  alt: string
  onError: () => void
  onLoad: (e: SyntheticEvent<HTMLImageElement>) => void
  'data-game': string
  'data-crop'?: string
  'data-wide'?: true
} {
  // of this picture alone: the same character may be shown in another one
  const [failed, setFailed] = useState('')
  const wanted = portraitUrl(character)
  const url = failed === wanted ? character.art : wanted
  const crop = pictureCrop(url)
  const [wide, setWide] = useState(false)
  return {
    src: toImgUrl(url),
    alt: `Portrait of ${character.name}`,
    onError: () => setFailed(wanted),
    // the figures of an added game may be in the middle of a landscape: the styles show that part of it
    onLoad: ({ currentTarget: img }) =>
      setWide(
        crop !== 'whole' && isAddedId(character.game) && img.naturalWidth > img.naturalHeight * 1.3
      ),
    'data-game': character.game,
    'data-wide': wide || undefined,
    'data-crop': crop && `${crop}-card`
  }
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
export function useTierView(
  tiers: TierList[],
  sources: SourceState[] | undefined,
  characters: Character[],
  kept?: KeptView,
  onKeep?: (changed: KeptView) => void
) {
  // By name and not by position: lists arrive one at a time, and what is on screen must not change for that.
  const [shown, setShown] = useState(kept?.shown ?? null)
  useEffect(() => onKeep?.({ shown }), [shown, onKeep])
  if (tiers.length === 0) return null
  const idOf = (i: number): string => sources?.[i]?.providerId ?? tiers[i].source
  const sourceIndex = Math.max(
    0,
    tiers.findIndex((_, i) => idOf(i) === shown?.source)
  )
  const list = tiers[sourceIndex]
  const source = idOf(sourceIndex)
  const wanted = shown?.source === source ? list.modes.findIndex((m) => m.mode === shown.mode) : 0
  const modeIndex = list.modes.length === 0 ? -1 : Math.max(0, wanted)
  const current = list.modes.at(modeIndex)
  if (shown?.source !== source || shown.mode !== current?.mode)
    setShown({ source, mode: current?.mode })
  return {
    list,
    sourceIndex,
    modeIndex,
    mode: current,
    rows: current ? tierRows(current) : [],
    byId: new Map(characters.map((c) => [c.id, c])),
    noteFor: disagreementNotes(tiers, sourceIndex),
    unrated: unratedCharacters(
      characters,
      list.experimental ? [list] : tiers.filter((t) => !t.experimental)
    ),
    state: sources?.[sourceIndex],
    selectSource: (i: number) => setShown({ source: idOf(i), mode: tiers[i].modes[0]?.mode }),
    selectMode: (i: number) => setShown({ source, mode: list.modes[i].mode })
  }
}

/** From here on the tier list has its label on the character too (see disagreementNotes). */
export const FAR_APART = 2

/** The two lists side by side, with the choices of mode and "Only differences"; null when there is nothing to compare. */
// The return type is the list of what the comparison needs.
// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
export function useComparison(
  tiers: TierList[],
  characters: Character[],
  kept?: KeptView,
  onKeep?: (changed: KeptView) => void
) {
  const [comparing, setComparing] = useState(kept?.comparing ?? false)
  const [mode, setMode] = useState(kept?.compareMode)
  const [onlyDifferences, setOnlyDifferences] = useState(kept?.onlyDifferences ?? false)
  useEffect(
    () => onKeep?.({ comparing, compareMode: mode, onlyDifferences }),
    [comparing, mode, onlyDifferences, onKeep]
  )
  // only between two published lists
  const published = tiers.filter((t) => !t.experimental)
  const [a, b] = published.length === 2 ? published : []
  const all = useMemo(() => (a && b ? compareTiers(a, b, characters) : null), [a, b, characters])
  const shownMode = mode && all?.modes.includes(mode) ? mode : undefined
  const rows = useMemo(
    () => (a && b && shownMode ? compareTiers(a, b, characters, shownMode)?.rows : all?.rows) ?? [],
    [a, b, characters, all, shownMode]
  )
  // a source that comes back later must not change what is on screen by itself
  if (!all && comparing) setComparing(false)
  if (!all) return null
  return {
    comparing,
    setComparing,
    lists: [a, b] as [TierList, TierList],
    whole: all.whole,
    scale: all.scale,
    modes: all.modes,
    mode: shownMode,
    setMode,
    onlyDifferences,
    setOnlyDifferences,
    rows: onlyDifferences ? rows.filter((r) => r.gap !== null && r.gap >= 1) : rows
  }
}

/**
 * Ref for a list that opens the page as far down as it was left. `ready`: the list has something to show. `text`: what
 * is searched for; another one is another list, which starts at the top.
 */
export function useKeptScroll({
  ready,
  kept,
  onKeep,
  text = ''
}: {
  ready: boolean
  kept?: KeptScroll
  onKeep?: (scroll: KeptScroll) => void
  text?: string
}): RefObject<HTMLDivElement | null> {
  const root = useRef<HTMLDivElement>(null)
  const last = useRef(kept)
  useLayoutEffect(() => {
    const main = root.current?.closest('main')
    if (!ready || !main || !onKeep) return
    const { theme } = document.documentElement.dataset
    // Not read when the view closes: what stands above it may be gone by then, and the browser moves the page for that.
    const keep = (): void => {
      last.current = { top: main.scrollTop, height: main.scrollHeight, theme, text }
      onKeep(last.current)
    }
    const from = last.current?.text === text ? last.current : undefined
    const resized = from && from.theme !== theme && from.height > 0
    // a list that got shorter needs nothing: the browser stops at its end
    main.scrollTop = resized ? (from.top / from.height) * main.scrollHeight : (from?.top ?? 0)
    keep()
    main.addEventListener('scroll', keep, { passive: true })
    return () => main.removeEventListener('scroll', keep)
  }, [ready, onKeep, text])
  return root
}
