import type { Build, BuildField, BuildVariant, Character, ShowcaseCharacter } from './types'
import { GAME_DATA } from './game-data'
import { characterFinder, normalizeName } from './names'

/** Every build on the source page; an old cache without `variants` becomes one variant from the top-level fields. */
export function buildVariants(b: Build): BuildVariant[] {
  if (b.variants && b.variants.length > 0) return b.variants
  return [
    {
      name: 'Build',
      weapons: b.weapons,
      sets: b.sets,
      planars: b.planars,
      mainStats: b.mainStats,
      subStats: b.subStats
    }
  ]
}

/** Lines of a build with labelled fields, null for one of Star Rail. A priority is one line, highest first. */
export function buildFields(b: Build, v: BuildVariant): BuildField[] | null {
  if (!v.fields) return null
  return [...v.fields, ...(b.fields ?? [])].map((f) =>
    /priority$/i.test(f.label) ? { ...f, values: [f.values.join(' › ')] } : f
  )
}

/** Page of a character in the index of a source: the one with its exact name first, then one of its other names. */
export function buildPage(
  index: Record<string, string>,
  character: Character,
  chars: Character[],
  aliases: Record<string, string>
): string | undefined {
  const find = characterFinder(chars, aliases)
  const own = Object.entries(index).filter(([n]) => find(n)?.character.id === character.id)
  const exact = own.find(([n]) => normalizeName(n) === normalizeName(character.name))
  return (exact ?? own[0])?.[1]
}

const normSet = (s: string): string => normalizeName(s.replace(/^the\s+/i, ''))

/** True when the build names relic sets and the character wears none of them, in any variant. */
export function wearsOtherSets(character: ShowcaseCharacter, build: Build): boolean {
  const recommended = buildVariants(build).flatMap((v) => v.sets.map(normSet))
  const worn = new Set(character.sets.map((s) => normSet(s.name)))
  return recommended.length > 0 && !recommended.some((s) => worn.has(s))
}

export interface TeamMember {
  /** name as the source writes it */
  name: string
  character: Character | null
  owned: boolean
}

/** Resolves source member names; unmatched names count as missing and keep the source name. */
export function teamMembers(
  members: string[],
  chars: Character[],
  owned: Set<string>
): TeamMember[] {
  const find = characterFinder(chars, chars.length ? GAME_DATA[chars[0].game].aliases : {})
  return members.map((name) => {
    const character = find(name)?.character ?? null
    return { name, character, owned: !!character && owned.has(character.id) }
  })
}

/** Display names of the members the user does not own (source name when unmatched). */
export function missingMembers(members: TeamMember[]): string[] {
  return members.filter((m) => !m.owned).map((m) => m.character?.name ?? m.name)
}
