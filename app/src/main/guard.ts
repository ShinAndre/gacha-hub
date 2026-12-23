import { normalizeName } from '../shared/names'
import { CharacterListSchema, TierListSchema } from '../shared/schemas'
import type { Cached } from '../shared/types'
import { MISSING_NAME } from './providers/tier-label'

/** After this time a shorter list is taken as it is: characters really removed must not block a source for ever. */
const TRUSTED_FOR = 7 * 24 * 60 * 60_000
const MAX_LOST = 2
const MAX_LOST_SHARE = 0.05

const keys = (names: string[]): Set<string> =>
  new Set(names.filter((n) => n !== MISSING_NAME).map(normalizeName).filter(Boolean))

/** Names of a roster, or of a tier list: all of them under '', then those of each mode. Null for other data. */
function namesOf(data: unknown): Map<string, Set<string>> | null {
  const roster = CharacterListSchema.safeParse(data)
  if (roster.success) return new Map([['', keys(roster.data.map((c) => c.name))]])
  const tiers = TierListSchema.safeParse(data)
  if (!tiers.success) return null
  const modes = tiers.data.modes.map((m) => [m.mode, m.entries.map((e) => e.sourceName)] as const)
  return new Map([['', keys(modes.flatMap(([, n]) => n))], ...modes.map(([m, n]) => [`mode ${m}`, keys(n)] as const)])
}

/** How many characters of the saved data are gone, where they are too many for a real change; otherwise 0. */
function lostCharacters(saved: unknown, fresh: unknown): number {
  const [before, after] = [namesOf(saved), namesOf(fresh)]
  if (!before || !after) return 0
  for (const [part, names] of before) {
    const lost = [...names].filter((n) => !after.get(part)?.has(n)).length
    if (lost > MAX_LOST && lost > names.size * MAX_LOST_SHARE) return lost
  }
  return 0
}

/** Whether a saved copy is too old (or has an impossible date) to be preferred to a new one that looks incomplete. */
export function isOutdated(saved: Cached<unknown>, now: Date): boolean {
  const age = now.getTime() - Date.parse(saved.fetchedAt)
  return !(age >= 0 && age <= TRUSTED_FOR)
}

/**
 * Compares a new roster or tier list with the saved one, whatever its source, and throws when characters disappeared:
 * a page read only in part looks like that. With an outdated saved copy it is only logged.
 */
export function requireNoLoss<T>(id: string, saved: Cached<T>, fresh: T, now: Date): void {
  const lost = lostCharacters(saved.data, fresh)
  if (lost === 0) return
  if (!isOutdated(saved, now))
    throw new Error(`The new list lost ${lost} characters; showing the previous one`)
  console.warn(`${id}: the new list lost ${lost} characters, accepted because the saved one is from ${saved.fetchedAt}`)
}
