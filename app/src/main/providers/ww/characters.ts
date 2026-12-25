import { initialsImage } from '../../../shared/imgUrl'
import { normalizeName } from '../../../shared/names'
import { CharacterListSchema } from '../../../shared/schemas'
import { BUILD_SOURCES } from '../../../shared/sources'
import type { Character } from '../../../shared/types'
import { fetchText } from '../../http'
import { slugFor } from '../added/tier'
import { fetchRosterPages, gachaggUrl, parseRosterPages, type RosterEntry } from '../gachagg'
import { requireRoster } from '../roster'
import type { Provider } from '../types'
import { isRover, parseWwList, type ListedResonator } from './game8-list'
import { NEWS_LIST, parseReveals, readArticle } from './official'

const SLUG = 'wuthering-waves'
/** About three quarters of the roster of December 2026. */
export const MIN_RESONATORS = 45

/** The posters of a resonator: the whole figure and the face. */
type Posters = [figure: string, face: string]

/** The site has the whole figure of everybody, with nothing around it, which the roster does not name. */
const picturesOf = (e: RosterEntry): Pick<Character, 'icon' | 'art' | 'portrait'> => {
  const figure = e.art.replace(/-(?:card|icon)\.webp$/, '-art.webp')
  return { icon: e.icon, art: figure, portrait: figure }
}

/**
 * The roster of gacha.gg with what Game8 knows: the weapon of each, the four forms of Rover, which gacha.gg has as one, and
 * the newest resonators, which it gets later. `posters`: pictures of those it does not have yet.
 */
export function joinResonators(
  roster: RosterEntry[],
  listed: ListedResonator[],
  posters: Map<string, Posters> = new Map()
): Character[] {
  const at = new Map(listed.map((l) => [normalizeName(l.name), l]))
  const rover = roster.find((e) => normalizeName(e.name) === 'rover')
  const known = roster
    .filter((e) => e !== rover)
    .map((e): Character => {
      const own = at.get(normalizeName(e.name))
      const element = own?.element ?? e.element
      return {
        id: e.slug,
        game: 'ww',
        name: e.name,
        rarity: e.rarity || (own?.rarity ?? 0),
        ...(element ? { element } : {}),
        ...(own ? { path: own.weapon } : {}),
        ...(e.role ? { role: e.role } : {}),
        ...picturesOf(e)
      }
    })
  const names = new Set(known.map((c) => normalizeName(c.name)))
  const others = listed
    .filter((l) => !names.has(normalizeName(l.name)))
    .map((l): Character => {
      const [figure, face] = posters.get(normalizeName(l.name)) ?? []
      const none = initialsImage(l.name)
      return {
        id: slugFor(l.name),
        game: 'ww',
        name: l.name,
        rarity: l.rarity,
        element: l.element,
        path: l.weapon,
        ...(isRover(l.name) && rover
          ? picturesOf(rover)
          : { icon: face ?? none, art: figure ?? none, portrait: figure ?? none })
      }
    })
  return requireRoster('gacha.gg and Game8', [...known, ...others], MIN_RESONATORS)
}

/** Posters of those gacha.gg does not have. Without them the others are still good. */
async function postersOf(names: string[]): Promise<Map<string, Posters>> {
  const found = new Map<string, Posters>()
  if (names.length === 0) return found
  try {
    const wanted = new Set(names.map(normalizeName))
    const reveals = parseReveals(await fetchText(NEWS_LIST))
    for (const { id, name } of reveals) {
      const key = normalizeName(name)
      if (!wanted.has(key)) continue
      const [figure, face] = (await readArticle(id)).filter((u) => !/\.gif$/i.test(u))
      if (figure && face) found.set(key, [figure, face])
    }
  } catch (e) {
    console.error('ww.characters: posters not read', e)
  }
  return found
}

export const wwCharacters: Provider<Character[]> = {
  id: 'ww.characters',
  game: 'ww',
  kind: 'characters',
  label: 'gacha.gg and Game8',
  sourceUrl: gachaggUrl(SLUG),
  schema: CharacterListSchema,
  fetch: async () => {
    const [pages, list] = await Promise.all([
      fetchRosterPages(SLUG),
      fetchText(BUILD_SOURCES.ww.url)
    ])
    const roster = parseRosterPages(pages)
    const listed = parseWwList(list, MIN_RESONATORS)
    const have = new Set(roster.map((e) => normalizeName(e.name)))
    const missing = listed.filter((l) => !isRover(l.name) && !have.has(normalizeName(l.name)))
    return joinResonators(roster, listed, await postersOf(missing.map((l) => l.name)))
  }
}
