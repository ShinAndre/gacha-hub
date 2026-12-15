import type { Character } from './types'

export function normalizeName(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]/g, '')
}

// alias normalizzato -> nome canonico normalizzato (nome in StarRailRes).
// Prydwen "March 7th • The Hunt" needs no alias: parseCharacters names id 1224 "March 7th (The Hunt)".
export const HSR_ALIASES: Record<string, string> = {
  // Prydwen "Aha" = StarRailRes "Aeon ★ Aha"
  aha: 'aeonaha',
  // Prydwen "March 7th • Evernight" = StarRailRes "Evernight" (March 7th's Remembrance form)
  march7thevernight: 'evernight',
  // Prydwen "Tingyun • Fugue" = StarRailRes "Fugue"
  tingyunfugue: 'fugue'
}

export function matchCharacter(
  name: string,
  chars: Character[],
  aliases: Record<string, string> = {}
): Character | null {
  const key = normalizeName(name)
  if (!key) return null
  const direct = chars.find((c) => normalizeName(c.name) === key)
  if (direct) return direct
  if (!Object.hasOwn(aliases, key)) return null
  const canonical = aliases[key]
  return chars.find((c) => normalizeName(c.name) === canonical) ?? null
}
