import type { Character } from './types'

export function normalizeName(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]/g, '')
}

// alias normalizzato -> nome canonico normalizzato. Da estendere in Task 7.
export const HSR_ALIASES: Record<string, string> = {}

export function matchCharacter(
  name: string,
  chars: Character[],
  aliases: Record<string, string> = {}
): Character | null {
  const key = normalizeName(name)
  const direct = chars.find((c) => normalizeName(c.name) === key)
  if (direct) return direct
  const canonical = aliases[key]
  if (canonical === undefined) return null
  return chars.find((c) => normalizeName(c.name) === canonical) ?? null
}
