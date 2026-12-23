import { CharacterListSchema } from '../../../shared/schemas'
import type { Character } from '../../../shared/types'
import { enkaUrl, fetchEnka, lookup, parseEnka, str } from '../enka'
import type { Provider } from '../types'

const IMAGES = 'https://enka.network'
const MIN_CHARACTERS = 49

// Internal names -> names shown in the game.
const ELEMENTS: Record<string, string> = {
  Physics: 'Physical',
  Fire: 'Fire',
  Ice: 'Ice',
  Elec: 'Electric',
  Ether: 'Ether',
  Wind: 'Wind',
  Lumen: 'Lumiflux'
}
const SPECIALTIES = ['Attack', 'Stun', 'Anomaly', 'Support', 'Defense', 'Rupture', 'Armorer']

// The game ranks agents S and A; as in the other games of the app the highest rank has five stars.
const RARITY: Record<string, number> = { 3: 4, 4: 5 }

/** An agent with a special attribute ("FireFrost", "Ice") also lists the one it belongs to: that one is used. */
const elementOf = (types: unknown): string | undefined =>
  Array.isArray(types)
    ? types.map((t) => lookup(ELEMENTS, t)).find((e) => e !== undefined)
    : undefined

export function parseZzzCharacters(avatars: unknown, locs: unknown): Character[] {
  return parseEnka(avatars, locs, {
    nameKey: 'Name',
    min: MIN_CHARACTERS,
    toCharacter: (id, name, raw) => {
      const [icon, image] = [str(raw.CircleIcon), str(raw.Image)]
      if (!icon || !image) return null
      const element = elementOf(raw.ElementTypes)
      const path = SPECIALTIES.find((s) => s === raw.ProfessionType)
      return {
        id,
        game: 'zzz',
        name,
        rarity: lookup(RARITY, raw.Rarity) ?? 0,
        ...(element ? { element } : {}),
        ...(path ? { path } : {}),
        icon: `${IMAGES}${icon}`,
        art: `${IMAGES}${image}`,
        portrait: `${IMAGES}${image}`
      }
    }
  })
}

export const zzzCharacters: Provider<Character[]> = {
  id: 'zzz.characters',
  game: 'zzz',
  kind: 'characters',
  label: 'Enka.Network',
  sourceUrl: enkaUrl('zzz'),
  schema: CharacterListSchema,
  fetch: async () => {
    const { avatars, locs } = await fetchEnka('zzz')
    return parseZzzCharacters(avatars, locs)
  }
}
