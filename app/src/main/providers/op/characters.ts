import { CharacterListSchema } from '../../../shared/schemas'
import type { Character } from '../../../shared/types'
import type { Provider } from '../types'
import { heroName, OP_IMAGES, OUTERPEDIA, readOp, type OpData } from './data'

/** About three quarters of the heroes there were in December 2026. */
const MIN_HEROES = 99

const ELEMENTS = ['fire', 'water', 'earth', 'light', 'dark']
const CLASSES = ['striker', 'defender', 'ranger', 'healer', 'mage']
const capital = (word: string): string => word[0].toUpperCase() + word.slice(1)

/** Its words for what a hero does. Who keeps the team alive is a healer or a tank, which its class says. */
const ROLES: Record<string, string> = { dps: 'DPS', support: 'Support', sustain: 'Sustain' }

export function toHeroes(
  heroes: OpData<'heroes'>,
  slugs: OpData<'slugs'>,
  reviews: OpData<'reviews'>
): Character[] {
  const list = Object.entries(slugs).flatMap(([slug, number]): Character[] => {
    const hero = heroes[number]
    if (!hero) return []
    const { rarity, element } = hero
    const word = reviews[number]?.role
    const role = word === 'sustain' && hero.class === 'defender' ? 'Tank' : word && ROLES[word]
    const art = `${OP_IMAGES}/full/IMG_${number}.webp`
    return [
      {
        id: slug,
        game: 'op',
        name: heroName(hero),
        rarity,
        ...(ELEMENTS.includes(element) ? { element: capital(element) } : {}),
        ...(CLASSES.includes(hero.class) ? { path: capital(hero.class) } : {}),
        ...(role ? { role } : {}),
        icon: `${OP_IMAGES}/faceicon/FI_${number}.png`,
        art,
        portrait: art
      }
    ]
  })
  if (list.length < MIN_HEROES)
    throw new Error(`Outerpedia: ${list.length} heroes (format changed?)`)
  return list.sort((a, b) => a.name.localeCompare(b.name, 'en'))
}

export const opCharacters: Provider<Character[]> = {
  id: 'op.characters',
  game: 'op',
  kind: 'characters',
  label: 'Outerpedia',
  sourceUrl: `${OUTERPEDIA}/characters`,
  schema: CharacterListSchema,
  fetch: async () =>
    toHeroes(...(await Promise.all([readOp('heroes'), readOp('slugs'), readOp('reviews')])))
}
