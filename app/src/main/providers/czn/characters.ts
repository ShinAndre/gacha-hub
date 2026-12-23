import { CharacterListSchema } from '../../../shared/schemas'
import type { Character } from '../../../shared/types'
import { fetchRosterPages, gachaggUrl, parseGachaggCharacters } from '../gachagg'
import type { Provider } from '../types'

const SLUG = 'chaos-zero-nightmare'
const MIN_CHARACTERS = 31

export const parseCznCharacters = (pages: string[]): Character[] =>
  parseGachaggCharacters(pages, 'czn', MIN_CHARACTERS)

export const cznCharacters: Provider<Character[]> = {
  id: 'czn.characters',
  game: 'czn',
  kind: 'characters',
  label: 'gacha.gg',
  sourceUrl: gachaggUrl(SLUG),
  schema: CharacterListSchema,
  fetch: async () => parseCznCharacters(await fetchRosterPages(SLUG))
}
