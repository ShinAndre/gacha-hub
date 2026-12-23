import { CharacterListSchema } from '../../../shared/schemas'
import type { Character } from '../../../shared/types'
import { enkaUrl, fetchEnka, lookup, parseEnka, str } from '../enka'
import type { Provider } from '../types'

const IMAGES = 'https://endfield.wiki.gg/images/'
const MIN_CHARACTERS = 27

// Internal names -> names shown in the game.
const ELEMENTS: Record<string, string> = {
  Physical: 'Physical',
  Fire: 'Heat',
  Pulse: 'Electric',
  Cryst: 'Cryo',
  Natural: 'Nature'
}
const CLASSES: Record<string, string> = {
  GUARD: 'Guard',
  CASTER: 'Caster',
  DEFENDER: 'Defender',
  VANGUARD: 'Vanguard',
  SUPPORTER: 'Supporter',
  ASSAULT: 'Striker'
}

// The wiki has a banner for each appearance of the Endministrator; the entry kept below is the male one.
const BANNER_NAMES: Record<string, string> = { Endministrator: 'Endministrator (Male)' }

const imageUrl = (name: string, kind: 'icon' | 'Banner'): string =>
  `${IMAGES}${encodeURIComponent(name.replace(/ /g, '_'))}_${kind}.png`

/**
 * The Endministrator is listed once per appearance: the first is kept.
 * Enka has no pictures for this game, those of the wiki go by the character's name.
 */
export function parseEfCharacters(avatars: unknown, locs: unknown): Character[] {
  return parseEnka(avatars, locs, {
    nameKey: 'NameHash',
    min: MIN_CHARACTERS,
    toCharacter: (_key, name, raw) => {
      // never the key of the object instead: the characters owned are saved by id
      const id = str(raw.StrId)
      if (!id) {
        console.warn(`Enka: ${name} has no StrId, left out of the roster`)
        return null
      }
      const element = lookup(ELEMENTS, raw.Element)
      const path = lookup(CLASSES, raw.Profession)
      const banner = imageUrl(lookup(BANNER_NAMES, name) ?? name, 'Banner')
      return {
        id,
        game: 'ef',
        name,
        rarity:
          typeof raw.Rarity === 'number' && raw.Rarity >= 1 && raw.Rarity <= 6 ? raw.Rarity : 0,
        ...(element ? { element } : {}),
        ...(path ? { path } : {}),
        icon: imageUrl(name, 'icon'),
        art: banner,
        portrait: banner
      }
    }
  })
}

export const efCharacters: Provider<Character[]> = {
  id: 'ef.characters',
  game: 'ef',
  kind: 'characters',
  label: 'Enka.Network',
  sourceUrl: enkaUrl('ef'),
  schema: CharacterListSchema,
  fetch: async () => {
    const { avatars, locs } = await fetchEnka('ef')
    return parseEfCharacters(avatars, locs)
  }
}
