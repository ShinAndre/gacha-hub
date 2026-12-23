import type { Build, Character, ShowcaseCharacter, SourceState, TierList } from '../../../shared/types'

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

export interface TierProps {
  tiers: TierList[]
  /** source state of each list, same order as `tiers` */
  sources?: SourceState[]
  characters: Character[]
  owned: Set<string>
  onOpen: (id: string) => void
}
