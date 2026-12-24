import { slugOf } from '../../../shared/added-id'
import { nameKey } from '../../../shared/names'
import type { AddedGameId, Character } from '../../../shared/types'
import { loadPage } from '../load-page'
import { clean } from '../tier-label'
import { pageData } from '../gachagg'
import { getPage } from './pages'

/** What another site says of a character: the whole figure, and what gacha.gg may leave out or not have at all. */
export type Extra = Pick<Character, 'id' | 'name' | 'element' | 'path' | 'icon' | 'art'> &
  Partial<Pick<Character, 'rarity' | 'role'>>
/** By the key of the name. */
export type Extras = Map<string, Extra>

/** With fewer the page changed. */
const MIN_CHARACTERS = 50
const OUTERPEDIA = 'https://outerpedia.com/characters'
const OUTERPEDIA_IMAGES = 'https://img.outerpedia.com/images/characters'
const ELEMENTS = ['Fire', 'Water', 'Earth', 'Light', 'Dark']
const CLASSES = ['Striker', 'Defender', 'Ranger', 'Healer', 'Mage']

/** Its words for what a hero does. Who keeps the team alive is a healer or a tank, which its class says. */
const ROLES: Record<string, string> = { dps: 'DPS', support: 'Support', sustain: 'Sustain' }

/** Rarity and role are only in the data of the page, one object for each hero. */
function whatTheyDo(html: string): Map<string, Pick<Extra, 'rarity' | 'role'>> {
  const found = new Map<string, Pick<Extra, 'rarity' | 'role'>>()
  for (const [hero, slug] of pageData(html).matchAll(
    /"slug":"([\w-]+)","name":(?:(?!"slug":)[\s\S])*/g
  )) {
    const rarity = Number(/"rarity":([1-3])\b/.exec(hero)?.[1] ?? 0)
    const word = /"role":"(\w+)"/.exec(hero)?.[1]
    const defends = word === 'sustain' && /"class":"defender"/.test(hero)
    const role = defends ? 'Tank' : word && ROLES[word]
    if (!found.has(slug))
      found.set(slug, { ...(rarity ? { rarity } : {}), ...(role ? { role } : {}) })
  }
  return found
}

/** The list of Outerpedia: the pictures of a character have its number, its element and its class in their names. */
export function parseOuterpedia(html: string): Extras {
  const $ = loadPage(html)
  const extras: Extras = new Map()
  const told = whatTheyDo(html)
  $('a[href*="/characters/"]').each((_, a) => {
    const files = $(a)
      .find('img')
      .toArray()
      .map((img) => $(img).attr('src') ?? '')
    const part = (name: RegExp): string | undefined =>
      files.map((f) => name.exec(f)?.[1]).find(Boolean)
    const number = part(/\/portrait\/CT_(\d+)\.\w+$/)
    const id = $(a).attr('href')?.split('/').at(-1)
    // not the text of the picture: "Demiurge Astei" is just "Astei" there, like the other one
    const name = clean($(a).siblings('[title]').first().attr('title'))
    if (!number || !id || !name) return
    const element = part(/\/CT_Element_(\w+)\.\w+$/)
    const path = part(/\/CT_Class_(\w+)\.\w+$/)
    extras.set(nameKey(id), {
      id,
      name,
      ...(element && ELEMENTS.includes(element) ? { element } : {}),
      ...(path && CLASSES.includes(path) ? { path } : {}),
      ...told.get(id),
      icon: `${OUTERPEDIA_IMAGES}/faceicon/FI_${number}.png`,
      art: `${OUTERPEDIA_IMAGES}/full/IMG_${number}.webp`
    })
  })
  if (extras.size < MIN_CHARACTERS)
    throw new Error(`Outerpedia: ${extras.size} characters (format changed?)`)
  return extras
}

/** Games gacha.gg knows too little of: slug, and the site that has the rest. */
const ELSEWHERE: Record<string, { url: string; images: string; parse: (html: string) => Extras }> =
  {
    outerplane: { url: OUTERPEDIA, images: OUTERPEDIA_IMAGES, parse: parseOuterpedia }
  }

/** The characters of the other site, for the games that need it. Those of the saved roster when it does not answer. */
export async function extrasOf(
  game: AddedGameId,
  saved?: () => Promise<Character[] | undefined>
): Promise<Extras> {
  const source = ELSEWHERE[slugOf(game)]
  if (!source) return new Map()
  try {
    return source.parse(await getPage(source.url))
  } catch (e) {
    console.error(`${game}: ${source.url} not read, what was saved of it stays`, e)
    const before = (await saved?.()) ?? []
    return new Map(
      before.filter((c) => c.art.startsWith(source.images)).map((c) => [nameKey(c.name), c])
    )
  }
}
