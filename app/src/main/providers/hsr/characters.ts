import { fetchJson } from '../../http'
import { CharacterListSchema } from '../../../shared/schemas'
import type { Character } from '../../../shared/types'
import type { Provider } from '../types'

export const SRH = 'https://raw.githubusercontent.com/Mar-7th/StarRailRes/master/'
const SOURCE_URL = `${SRH}index_new/en/characters.json`

interface RawEntry {
  id?: unknown
  name?: unknown
  rarity?: unknown
  element?: unknown
  path?: unknown
}

const str = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined)

/** StarRailRes characters.json (object keyed by id) -> Character[]. Entries without id or name are dropped. */
export function parseCharacters(json: unknown): Character[] {
  if (!json || typeof json !== 'object') return []
  const out: Character[] = []
  for (const raw of Object.values(json as Record<string, RawEntry>)) {
    if (!raw || typeof raw !== 'object') continue
    const id = typeof raw.id === 'number' ? String(raw.id) : str(raw.id)
    const name = str(raw.name)
    if (!id || !name) continue
    const c: Character = {
      id,
      game: 'hsr',
      name,
      rarity: typeof raw.rarity === 'number' ? raw.rarity : 0,
      icon: `${SRH}icon/character/${id}.png`,
      art: `${SRH}image/character_preview/${id}.png`
    }
    const element = str(raw.element)
    const path = str(raw.path)
    if (element) c.element = element
    if (path) c.path = path
    out.push(c)
  }
  return out
}

/** Remote URLs to prefetch: icon, art and big portrait for every character. */
export function characterImageUrls(chars: Character[]): string[] {
  return chars.flatMap((c) => [c.icon, c.art, `${SRH}image/character_portrait/${c.id}.png`])
}

export const hsrCharacters: Provider<Character[]> = {
  id: 'hsr.characters',
  game: 'hsr',
  kind: 'characters',
  label: 'StarRailRes',
  sourceUrl: SOURCE_URL,
  schema: CharacterListSchema,
  fetch: async () => parseCharacters(await fetchJson<unknown>(SOURCE_URL))
}
