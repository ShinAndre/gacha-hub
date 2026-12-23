import { normalizeName } from '../../shared/names'
import type { Character } from '../../shared/types'

/**
 * Throws when a roster has fewer than `min` characters, or when most of them lack element, role or rarity (a renamed
 * field), so that the old cache is kept. A few values the app does not know yet are fine.
 */
export function requireRoster(source: string, characters: Character[], min: number): Character[] {
  const names = new Set(characters.map((c) => normalizeName(c.name))).size
  if (names < min)
    throw new Error(`${source}: ${names} characters, expected at least ${min} (format changed?)`)
  for (const field of ['element', 'path', 'rarity'] as const) {
    const missing = characters.filter((c) => !c[field]).length
    if (missing * 2 > characters.length)
      throw new Error(
        `${source}: ${missing} of ${characters.length} characters without ${field} (format changed?)`
      )
  }
  return characters
}
