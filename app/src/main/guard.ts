import { normalizeName } from '../shared/names'
import { CharacterListSchema, TierListSchema } from '../shared/schemas'
import type { KnownNames } from './providers/known-names'
import { MISSING_NAME, RefusedError } from './providers/tier-label'

const MAX_LOST = 2
const MAX_LOST_SHARE = 0.05

/**
 * Characters of a roster, or of a tier list: all of them under '', then those of each mode. Null for other data.
 * A known one is its id, so that another spelling is the same character.
 */
function charactersOf(data: unknown, known?: KnownNames): Map<string, Set<string>> | null {
  const keys = (names: string[]): Set<string> =>
    new Set(
      names
        .filter((n) => n !== MISSING_NAME)
        .map(normalizeName)
        .filter(Boolean)
        .map((key) => known?.get(key) ?? key)
    )
  const roster = CharacterListSchema.safeParse(data)
  if (roster.success) return new Map([['', keys(roster.data.map((c) => c.name))]])
  const tiers = TierListSchema.safeParse(data)
  if (!tiers.success) return null
  const modes = tiers.data.modes.map((m) => [m.mode, m.entries.map((e) => e.sourceName)] as const)
  return new Map([
    ['', keys(modes.flatMap(([, n]) => n))],
    ...modes.map(([m, n]) => [`mode ${m}`, keys(n)] as const)
  ])
}

/** How many characters of the saved data are gone, where they are too many for a real change; otherwise 0. */
function lostCharacters(saved: unknown, fresh: unknown, known?: KnownNames): number {
  const [before, after] = [charactersOf(saved, known), charactersOf(fresh, known)]
  if (!before || !after) return 0
  for (const [part, characters] of before) {
    const lost = [...characters].filter((c) => !after.get(part)?.has(c)).length
    if (lost > MAX_LOST && lost > characters.size * MAX_LOST_SHARE) return lost
  }
  return 0
}

/**
 * Compares a new roster or tier list with the saved one, whatever its source, and throws when characters disappeared:
 * a page read only in part looks like that. `lenient` only logs it.
 */
export function requireNoLoss(
  id: string,
  saved: unknown,
  fresh: unknown,
  lenient: boolean,
  known?: KnownNames
): void {
  const lost = lostCharacters(saved, fresh, known)
  if (lost === 0) return
  if (!lenient)
    throw new RefusedError(`The new list lost ${lost} characters; showing the previous one`)
  console.warn(`${id}: the new list lost ${lost} characters, accepted after refusing it for a week`)
}
