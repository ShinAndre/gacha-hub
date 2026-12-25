import { CharacterListSchema } from '../../../shared/schemas'
import type { Character } from '../../../shared/types'
import { fetchRosterPages, gachaggUrl, parseGachaggCharacters } from '../gachagg'
import type { Provider } from '../types'

export const LC_SLUG = 'limbus-company'
const MIN_CHARACTERS = 150

export const parseLcCharacters = (pages: string[]): Character[] =>
  parseGachaggCharacters(pages, 'lc', MIN_CHARACTERS)

export const lcCharacters: Provider<Character[]> = {
  id: 'lc.characters',
  game: 'lc',
  kind: 'characters',
  label: 'gacha.gg',
  sourceUrl: gachaggUrl(LC_SLUG),
  schema: CharacterListSchema,
  fetch: async () => parseLcCharacters(await fetchRosterPages(LC_SLUG))
}

/** Number of an identity in the game, from its picture ("thumb/10216.webp"): other sites know it by that. */
export const identityNumber = (c: Pick<Character, 'art'>): string | undefined =>
  /\/(\d{5})\.webp$/.exec(c.art)?.[1]
