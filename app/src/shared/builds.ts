import type { Build, BuildVariant, Character } from './types'
import { HSR_ALIASES, matchCharacter } from './names'

/** Every build on the source page; an old cache without `variants` becomes one variant from the top-level fields. */
export function buildVariants(b: Build): BuildVariant[] {
  if (b.variants && b.variants.length > 0) return b.variants
  return [{ name: 'Build', weapons: b.weapons, sets: b.sets, planars: b.planars, mainStats: b.mainStats, subStats: b.subStats }]
}

export interface TeamMember {
  /** name as the source writes it */
  name: string
  character: Character | null
  owned: boolean
}

/** Resolves source member names; unmatched names count as missing and keep the source name. */
export function teamMembers(members: string[], chars: Character[], owned: Set<string>): TeamMember[] {
  return members.map((name) => {
    const character = matchCharacter(name, chars, HSR_ALIASES)
    return { name, character, owned: !!character && owned.has(character.id) }
  })
}

/** Display names of the members the user does not own (source name when unmatched). */
export function missingMembers(members: TeamMember[]): string[] {
  return members.filter((m) => !m.owned).map((m) => m.character?.name ?? m.name)
}
