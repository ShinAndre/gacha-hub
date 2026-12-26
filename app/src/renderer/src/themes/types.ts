import type {
  Build,
  Character,
  ShowcaseCharacter,
  SourceState,
  TierList
} from '../../../shared/types'

export interface GridProps {
  characters: Character[]
  owned: Set<string>
  onOpen: (id: string) => void
}

export interface DetailProps {
  character: Character
  build: Build | null
  buildState: SourceState | null
  owned: boolean
  onToggleOwned: () => void
  showcase?: ShowcaseCharacter
  characters: Character[]
  ownedSet: Set<string>
  /** what the tier lists rank for the character, when it is not just the character (see rankedNames) */
  rankedAs?: { source: string; names: string[] }[]
  /** opens another character, for themes that keep the roster next to the detail */
  onOpen: (id: string) => void
}

/** How far down a list was left. */
export interface KeptScroll {
  top: number
  /** height of the page then, for a theme whose cards have another size */
  height: number
  theme?: string
  /** text searched for */
  text: string
}

/** The lists of a game as they were left: choices made in the tier list, and how far down each was scrolled. */
export interface KeptView {
  /** provider of the list on screen and its mode */
  shown?: { source: string; mode?: string } | null
  comparing?: boolean
  /** mode of the comparison, all of them when missing */
  compareMode?: string
  onlyDifferences?: boolean
  /** of the tier list */
  scroll?: KeptScroll
  /** of the character grid */
  grid?: KeptScroll
}

export interface TierProps {
  tiers: TierList[]
  /** the choices of the last time, read when the view opens */
  kept?: KeptView
  onKeep?: (changed: KeptView) => void
  /** text searched for, the same of the character grid; without `onSearch` there is no field */
  search?: string
  onSearch?: (text: string) => void
  /** source state of each list, same order as `tiers` */
  sources?: SourceState[]
  characters: Character[]
  owned: Set<string>
  onOpen: (id: string) => void
}
