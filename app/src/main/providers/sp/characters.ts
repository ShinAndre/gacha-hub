import { CharacterListSchema } from '../../../shared/schemas'
import type { Character } from '../../../shared/types'
import { fetchRosterPages, gachaggUrl, parseGachaggCharacters } from '../gachagg'
import type { Provider } from '../types'

const SLUG = 'silver-palace'
const MIN_CHARACTERS = 15

export const parseSpCharacters = (pages: string[]): Character[] =>
  parseGachaggCharacters(pages, 'sp', MIN_CHARACTERS)

export const spCharacters: Provider<Character[]> = {
  id: 'sp.characters',
  game: 'sp',
  kind: 'characters',
  label: 'gacha.gg',
  sourceUrl: gachaggUrl(SLUG),
  schema: CharacterListSchema,
  fetch: async () => parseSpCharacters(await fetchRosterPages(SLUG))
}
