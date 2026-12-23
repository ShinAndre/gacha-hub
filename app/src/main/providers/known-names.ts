import { normalizeName } from '../../shared/names'
import type { Character } from '../../shared/types'

/** Normalised name -> id, for every name a character of the saved roster is known by. */
export type KnownNames = Map<string, string>

/** Own names first, then the other names of the characters, then the alias table of the game. */
export function knownNames(chars: Character[], aliases: Record<string, string>): KnownNames {
  const known: KnownNames = new Map()
  const add = (key: string, id: string | undefined): void => {
    if (key && id !== undefined && !known.has(key)) known.set(key, id)
  }
  for (const c of chars) add(normalizeName(c.name), c.id)
  for (const c of chars) for (const a of c.aliases ?? []) add(normalizeName(a), c.id)
  for (const [alias, name] of Object.entries(aliases)) add(alias, known.get(name))
  return known
}

/**
 * Ids of the characters a text names, whatever its case and punctuation. Whole words only ("December" does not name
 * Ember), and the longest name wins ("Robin Summeretto" does not name Robin), but no name goes across a separator
 * ("Robin, Summeretto" does).
 */
export function charactersIn(text: string, known: KnownNames): Set<string> {
  const longest = Math.max(0, ...[...known.keys()].map((k) => k.length))
  const found = new Set<string>()
  for (const part of text.split(/[,;/|]/)) {
    const words = part
      .split(/[^\p{L}\p{N}\p{M}]+/u)
      .map(normalizeName)
      .filter(Boolean)
    for (let at = 0; at < words.length; ) {
      let next = at + 1
      let id: string | undefined
      for (let end = at, joined = ''; end < words.length && joined.length <= longest; end++) {
        joined += words[end]
        if (!known.has(joined)) continue
        id = known.get(joined)
        next = end + 1
      }
      if (id !== undefined) found.add(id)
      at = next
    }
  }
  return found
}
