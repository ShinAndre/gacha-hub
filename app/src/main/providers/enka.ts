import { fetchJson } from '../http'
import type { Character } from '../../shared/types'

/** Game data that EnkaNetwork publishes for its API: one folder per game. */
const STORE = 'https://raw.githubusercontent.com/EnkaNetwork/API-docs/master/store'

export type EnkaGame = 'zzz' | 'ef'
export type EnkaAvatar = Record<string, unknown>

export const enkaUrl = (game: EnkaGame): string => `${STORE}/${game}/avatars.json`

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
export const str = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined)

/** Value of a table for a key of the data; undefined when the table does not have it. */
export const lookup = <T>(table: Record<string, T>, key: unknown): T | undefined =>
  (typeof key === 'string' || typeof key === 'number') && Object.hasOwn(table, key) ? table[key] : undefined

/**
 * Roster from avatars.json (object keyed by id) and locs.json (language -> text key -> text).
 * Entries without an English name are left out; of entries with the same name the first one is kept.
 * Throws below `min` characters, or when most of them lack element, role or rarity (a renamed field), so that the
 * old cache is kept. A few values the app does not know yet are fine.
 */
export function parseEnka(
  avatars: unknown,
  locs: unknown,
  opts: { nameKey: string; min: number; toCharacter: (id: string, name: string, raw: EnkaAvatar) => Character | null }
): Character[] {
  const texts = isRecord(locs) && isRecord(locs.en) ? locs.en : {}
  const byName = new Map<string, Character>()
  for (const [id, raw] of Object.entries(isRecord(avatars) ? avatars : {})) {
    if (!isRecord(raw)) continue
    const name = str(lookup(texts, raw[opts.nameKey]))
    if (!name || byName.has(name)) continue
    const character = opts.toCharacter(id, name, raw)
    if (character) byName.set(name, character)
  }
  if (byName.size < opts.min)
    throw new Error(`Enka: ${byName.size} characters, expected at least ${opts.min} (format changed?)`)
  const characters = [...byName.values()]
  for (const field of ['element', 'path', 'rarity'] as const) {
    const missing = characters.filter((c) => !c[field]).length
    if (missing * 2 > characters.length)
      throw new Error(`Enka: ${missing} of ${characters.length} characters without ${field} (format changed?)`)
  }
  return characters
}

export async function fetchEnka(game: EnkaGame): Promise<{ avatars: unknown; locs: unknown }> {
  const [avatars, locs] = await Promise.all([
    fetchJson<unknown>(enkaUrl(game)),
    fetchJson<unknown>(`${STORE}/${game}/locs.json`)
  ])
  return { avatars, locs }
}
