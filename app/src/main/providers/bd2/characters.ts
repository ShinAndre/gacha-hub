import { CharacterListSchema } from '../../../shared/schemas'
import type { Character } from '../../../shared/types'
import {
  characterFields,
  fetchRosterPages,
  gachaggUrl,
  parseRosterPages,
  requireFewSkipped,
  type RosterEntry
} from '../gachagg'
import { requireRoster } from '../roster'
import type { Provider } from '../types'

const SLUG = 'brown-dust-2'
const MIN_CHARACTERS = 66

/** Number of a costume, from its picture ("61902-card.webp"): that of the character and two digits. */
const costumeNumber = (e: RosterEntry): number | undefined => {
  const digits = /\/(\d{3,})-[a-z]+\.\w+$/.exec(e.art)?.[1]
  return digits === undefined ? undefined : Number(digits)
}

/** Words that all the names end with: "Kind Liberator Samay", "Kind Student Samay" -> "Samay". */
function commonEnding(names: string[]): string {
  const [first, ...others] = names.map((n) => n.split(' '))
  let n = 0
  while (n < first.length && others.every((o) => o.at(-1 - n) === first.at(-1 - n))) n++
  return first.slice(first.length - n).join(' ')
}

/**
 * The page lists costumes, each under its own name, and most characters also under their plain one. They are grouped
 * by the number in their pictures: Justia and Sacred Justia are two characters. The other names become `aliases`.
 */
export function parseBd2Characters(pages: string[]): Character[] {
  const groups = new Map<number, { number: number; entry: RosterEntry }[]>()
  let skipped = 0
  for (const entry of parseRosterPages(pages)) {
    const number = costumeNumber(entry)
    if (number === undefined) {
      skipped++
      continue
    }
    const id = Math.floor(number / 100)
    groups.set(id, [...(groups.get(id) ?? []), { number, entry }])
  }
  requireFewSkipped(skipped, 'a number in their picture')
  const characters = [...groups].map(([id, costumes]): Character => {
    const names = costumes.map((c) => c.entry.name)
    const shortest = names.reduce((a, b) => (b.length < a.length ? b : a))
    const name = commonEnding(names) || shortest
    const first = costumes.reduce((a, b) => (b.number < a.number ? b : a))
    const { entry } = costumes.find((c) => c.entry.name === name) ?? first
    const aliases = names.filter((n) => n !== name).sort()
    // The site's own faces are of any size, anywhere in their picture; the busts of the cards are all alike.
    const icon = entry.art
    return {
      id: String(id),
      ...characterFields('bd2', entry),
      icon,
      name,
      ...(aliases.length > 0 ? { aliases } : {})
    }
  })
  // costume names decide the order of the page
  characters.sort((a, b) => b.rarity - a.rarity || a.name.localeCompare(b.name, 'en'))
  return requireRoster('gacha.gg', characters, MIN_CHARACTERS)
}

export const bd2Characters: Provider<Character[]> = {
  id: 'bd2.characters',
  game: 'bd2',
  kind: 'characters',
  label: 'gacha.gg',
  sourceUrl: gachaggUrl(SLUG),
  schema: CharacterListSchema,
  fetch: async () => parseBd2Characters(await fetchRosterPages(SLUG))
}
