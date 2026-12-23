import { fetchJson } from '../../http'
import { CharacterListSchema } from '../../../shared/schemas'
import type { Character } from '../../../shared/types'
import { requireRoster } from '../roster'
import type { Provider } from '../types'

export const SRH = 'https://raw.githubusercontent.com/Mar-7th/StarRailRes/master/'
const SOURCE_URL = `${SRH}index_new/en/characters.json`
const MIN_CHARACTERS = 70

interface RawEntry {
  id?: unknown
  name?: unknown
  rarity?: unknown
  element?: unknown
  path?: unknown
}

const str = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined)

// Trailblazer entries use ids for each path's internal name.
const PATH_NAMES: Record<string, string> = {
  Warrior: 'Destruction',
  Knight: 'Preservation',
  Shaman: 'Harmony',
  Memory: 'Remembrance'
}

// StarRailRes gives both March 7th forms the same name; name matching needs them distinct.
const NAME_OVERRIDES: Record<string, string> = { '1224': 'March 7th (The Hunt)' }

/** StarRailRes characters.json (object keyed by id) -> Character[]. Entries without id or name are dropped. */
export function parseCharacters(json: unknown): Character[] {
  if (!json || typeof json !== 'object') return []
  const out: Character[] = []
  const seenTb = new Map<string, Character>()
  for (const raw of Object.values(json as Record<string, RawEntry>)) {
    if (!raw || typeof raw !== 'object') continue
    const id = typeof raw.id === 'number' ? String(raw.id) : str(raw.id)
    let name = id ? (NAME_OVERRIDES[id] ?? str(raw.name)) : str(raw.name)
    if (!id || !name || typeof raw.rarity !== 'number') continue
    const path = str(raw.path)
    if (/^\{.*\}$/.test(name)) {
      // Trailblazer placeholder: one card per path (lowest id; boy/girl share the kit).
      const label = path ? (PATH_NAMES[path] ?? path) : 'Trailblazer'
      name = path ? `Trailblazer (${label})` : 'Trailblazer'
      const prev = seenTb.get(name)
      if (prev !== undefined && Number(prev.id) <= Number(id)) continue
      if (prev !== undefined) out.splice(out.indexOf(prev), 1)
    }
    const c: Character = {
      id,
      game: 'hsr',
      name,
      rarity: raw.rarity,
      icon: `${SRH}icon/character/${id}.png`,
      art: `${SRH}image/character_preview/${id}.png`
    }
    const element = str(raw.element)
    if (element) c.element = element
    if (path) c.path = path
    if (name.startsWith('Trailblazer')) seenTb.set(name, c)
    out.push(c)
  }
  return out
}

/** The whole roster; throws when requireRoster does. */
export const parseRoster = (json: unknown): Character[] =>
  requireRoster('StarRailRes', parseCharacters(json), MIN_CHARACTERS)

export const hsrCharacters: Provider<Character[]> = {
  id: 'hsr.characters',
  game: 'hsr',
  kind: 'characters',
  label: 'StarRailRes',
  sourceUrl: SOURCE_URL,
  schema: CharacterListSchema,
  fetch: async () => parseRoster(await fetchJson<unknown>(SOURCE_URL))
}
