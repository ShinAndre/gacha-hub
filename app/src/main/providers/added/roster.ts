import { slugOf } from '../../../shared/added-id'
import type { AddedGameId, Character } from '../../../shared/types'
import { nameKey } from '../../../shared/names'
import { HttpError } from '../../http'
import { fetchRosterPages, parseRosterPages, type RosterEntry } from '../gachagg'
import { extrasOf, type Extras } from './elsewhere'
import { characterPage, getPage, notThere } from './pages'
import { rankedEntries } from './ranked'

/** With fewer the page changed: no gacha has so few. */
const MIN_CHARACTERS = 5
/** Summoners War has over a thousand characters. */
const MAX_PAGES = 40
/** Pages looked at to learn where the site keeps the whole figures. */
const SAMPLES = 3

/** How the address of the whole figure is made from that of the small picture. */
export interface FigureRule {
  from: [before: string, after: string]
  to: [before: string, after: string]
}

const mostCommon = (values: string[]): string | undefined => {
  const count = new Map<string, number>()
  for (const v of values) count.set(v, (count.get(v) ?? 0) + 1)
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0]
}
const ENDING = /(?:-[a-z]+)?\.webp$/
const SMALL = /(?:icon|avatar|face|tile|card|thumb|skill|weapon|item|banner)/i
const WHOLE = /full|splash|standing|portrait|gacha|figure|art|avatarimg/i

/** What the small pictures of a roster have around the part that changes. */
export function shapeOf(arts: string[]): FigureRule['from'] | null {
  const folder = mostCommon(arts.map((a) => a.slice(0, a.lastIndexOf('/') + 1)))
  const files = arts.flatMap((a) => (folder && a.startsWith(folder) ? a.slice(folder.length) : []))
  const after = mostCommon(files.map((f) => ENDING.exec(f)?.[0] ?? ''))
  if (!folder || !after) return null
  const names = files.filter((f) => f.endsWith(after)).map((f) => f.slice(0, -after.length))
  if (names.length < SAMPLES) return null
  // what they all start with, up to a separator: "UI_AvatarIcon_"
  let same = names[0]
  for (const n of names) while (!n.startsWith(same)) same = same.slice(0, -1)
  return [folder + same.slice(0, Math.max(same.lastIndexOf('_'), same.lastIndexOf('-')) + 1), after]
}

const middle = (address: string, [before, after]: [string, string]): string | null =>
  address.startsWith(before) &&
  address.endsWith(after) &&
  address.length > before.length + after.length
    ? address.slice(before.length, -after.length)
    : null

/** Pictures of the site a page names, however their address is written. */
const picturesOf = (html: string): string[] => [
  ...new Set(
    [...html.replace(/%2F/gi, '/').matchAll(/\/img\/[\w./'()-]+?\.webp/g)].map(
      (m) => `https://www.gacha.gg${m[0]}`
    )
  )
]

/** The rule that finds, on every one of these pages, a large picture of the character the page is about. */
export function findRule(
  shape: FigureRule['from'],
  samples: { art: string; html: string }[]
): FigureRule | null {
  const seen = samples.flatMap(({ art, html }) => {
    const name = middle(art, shape)
    return name ? [{ name, pictures: picturesOf(html) }] : []
  })
  if (seen.length < 2) return null
  const [first, ...rest] = seen
  const rules = first.pictures.flatMap((p): FigureRule[] => {
    const file = p.lastIndexOf('/') + 1
    const at = p.indexOf(first.name, file)
    if (at < 0) return []
    const to: FigureRule['to'] = [p.slice(0, at), p.slice(at + first.name.length)]
    const own = to[0].slice(file) + to[1]
    if (!WHOLE.test(own) || SMALL.test(own.replace(/avatarimg/i, ''))) return []
    return rest.every((s) => s.pictures.includes(to[0] + s.name + to[1]))
      ? [{ from: shape, to }]
      : []
  })
  return rules[0] ?? null
}

export const wholeFigure = (rule: FigureRule | null, art: string): string | undefined => {
  const name = rule && middle(art, rule.from)
  return name ? rule.to[0] + name + rule.to[1] : undefined
}

/** Rules found while the app is open; a game without one is looked at again at the next start. */
const rules = new Map<AddedGameId, FigureRule | null>()

/** A few characters that say how the pages of a game are made. */
export const samplesOf = <T>(all: T[]): T[] =>
  [...new Set([0, all.length >> 1, all.length - 1])]
    .filter((i) => i in all)
    .map((i) => all[i])
    .slice(0, SAMPLES)

async function figureRule(game: AddedGameId, entries: RosterEntry[]): Promise<FigureRule | null> {
  const known = rules.get(game)
  if (known !== undefined) return known
  // the characters of a ranking have no page to look at
  if (entries.some((e) => e.ranked)) return null
  const shape = shapeOf(entries.map((e) => e.art))
  if (!shape) return null
  try {
    const samples = await Promise.all(
      samplesOf(entries.filter((e) => middle(e.art, shape))).map(async (e) => ({
        art: e.art,
        html: await getPage(characterPage(game, e.slug))
      }))
    )
    const rule = findRule(shape, samples)
    rules.set(game, rule)
    return rule
  } catch (e) {
    console.error(`${game}: whole figures not looked for`, e)
    return null
  }
}

/** The roster of an added game as the site gives it: not every game has a rarity or an element. */
export function toCharacters(
  game: AddedGameId,
  entries: RosterEntry[],
  rule: FigureRule | null,
  extras: Extras = new Map()
): Character[] {
  if (entries.length < MIN_CHARACTERS)
    throw new Error(`gacha.gg: ${entries.length} characters (format changed?)`)
  const known = new Set(entries.map((e) => nameKey(e.name)))
  const added = [...extras].flatMap(([key, x]) => (known.has(key) ? [] : [x]))
  return [
    ...entries.map((e) => {
      const extra = extras.get(nameKey(e.name))
      const element = extra?.element ?? e.element
      const path = extra?.path ?? e.role
      return {
        id: e.slug,
        game,
        name: e.name,
        rarity: e.rarity || (extra?.rarity ?? 0),
        ...(element ? { element } : {}),
        ...(path ? { path } : {}),
        ...(extra?.role ? { role: extra.role } : {}),
        icon: e.icon,
        art: extra?.art ?? e.art,
        portrait: extra?.art ?? wholeFigure(rule, e.art) ?? e.art
      }
    }),
    ...added.map(({ id, name, element, path, rarity = 0, role, icon, art }) => ({
      id,
      game,
      name,
      rarity,
      ...(element ? { element } : {}),
      ...(path ? { path } : {}),
      ...(role ? { role } : {}),
      icon,
      art,
      portrait: art
    }))
  ].sort((a, b) => (added.length ? a.name.localeCompare(b.name) : 0))
}

/** The roster of gacha.gg or, for a game without one there, the characters somebody ranks. */
export async function rosterEntries(game: AddedGameId): Promise<RosterEntry[]> {
  try {
    const entries = parseRosterPages(await fetchRosterPages(slugOf(game), getPage, MAX_PAGES), true)
    // names alone, with nothing about them yet
    if (entries.length > 0) return entries
  } catch (e) {
    if (!(e instanceof HttpError) || e.status !== 404) throw e
  }
  return rankedEntries(game)
}

export async function addedCharacters(
  game: AddedGameId,
  saved?: () => Promise<Character[] | undefined>
): Promise<Character[]> {
  const entries = await rosterEntries(game)
  if (entries.length === 0) throw notThere('Characters', characterPage(game, ''))
  const [rule, extras] = await Promise.all([figureRule(game, entries), extrasOf(game, saved)])
  return toCharacters(game, entries, rule, extras)
}
