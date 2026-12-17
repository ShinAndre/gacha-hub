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
}

export interface TierProps {
  tiers: TierList[]
  characters: Character[]
  owned: Set<string>
  onOpen: (id: string) => void
}
