import { GACHAGG } from '../../../shared/added-games'
import { slugOf } from '../../../shared/added-id'
import { normalizeName } from '../../../shared/names'
import type { AddedGameId } from '../../../shared/types'
import { fetchText, HttpError } from '../../http'
import { loadPage } from '../load-page'
import { requireWholePage } from '../page-date'
import { clean } from '../tier-label'
import { game8Url } from '../builds/shared'
import type { AnyNode } from 'domhandler'
import type { CheerioAPI } from 'cheerio'

/** The sources of a game share several pages: each is asked for once in this time. */
const MINUTES = 5 * 60_000

const pages = new Map<string, Promise<string>>()

export function getPage(
  url: string,
  getText: (url: string) => Promise<string> = fetchText
): Promise<string> {
  const known = pages.get(url)
  if (known) return known
  const page = getText(url)
  pages.set(url, page)
  const forget = (): void => {
    if (pages.get(url) === page) pages.delete(url)
  }
  page.catch(forget)
  setTimeout(forget, MINUTES).unref?.()
  return page
}
export const forgetPages = (): void => pages.clear()

/** The site has no such page: nothing went wrong, the game just does not have that part there. */
export const notThere = (what: string, url: string): HttpError =>
  new HttpError(`${what} not found on ${new URL(url).host}`, url, 404)

export const gachaggPage = (game: AddedGameId, page: string): string =>
  `${GACHAGG}/${slugOf(game)}/${page}`
export const characterPage = (game: AddedGameId, id: string): string =>
  gachaggPage(game, `characters/${encodeURIComponent(id)}`)

const GAME8 = 'https://game8.co/games'
/** "The" in front of a name is on one site and not on the other. */
const key = (name: string): string => normalizeName(name.replace(/^the\s+/i, ''))
const words = (name: string): string[] =>
  name
    .replace(/^the\s+/i, '')
    .split(/[^\p{L}\p{N}]+/u)
    .map(normalizeName)
    .filter(Boolean)

/** Games the two sites call by names too far apart: slug of gacha.gg, name of the folder of Game8. */
const CALLED: Record<string, string> = { 'persona-5-x': 'Persona 5 Phantom X' }

/**
 * Folder of a game in the list of Game8. The same name first; else the one folder that goes on after the name, or that the
 * name goes on after ("Uma Musume" is in "Umamusume-Pretty-Derby"), unless that one is another game of the catalogue:
 * "Arknights" is not "Arknights-Endfield".
 */
export function findFolder(
  html: string,
  name: string,
  slug: string,
  others: { id: string; name: string }[]
): string | undefined {
  const $ = loadPage(html)
  const folders = new Map<string, string>()
  $('a[href*="/games/"]').each((_, a) => {
    const folder = /\/games\/([\w-]+)\/?$/.exec($(a).attr('href') ?? '')?.[1]
    if (folder) folders.set(folder, folder.replace(/-/g, ' '))
  })
  const wanted = new Set([key(name), key(slug.replace(/-/g, ' ')), key(CALLED[slug] ?? name)])
  const same = [...folders].find(([, title]) => wanted.has(key(title)))
  if (same) return same[0]
  const taken = new Set(
    others
      .filter((o) => o.id !== `x-${slug}`)
      .flatMap((o) => [key(o.name), key(o.id.replace(/^x-/, '').replace(/-/g, ' '))])
  )
  const starts = (long: string[], short: string[]): boolean => {
    // whole words, however they are separated
    let joined = ''
    for (const w of long) {
      joined += w
      if (joined === short.join('')) return true
    }
    return false
  }
  const near = [...folders].filter(([, title]) => {
    if (taken.has(key(title))) return false
    return [name, slug.replace(/-/g, ' ')].some((n) => {
      const [ours, theirs] = [words(n), words(title)]
      // one short word says too little
      if (Math.min(ours.join('').length, theirs.join('').length) < 6) return false
      return starts(theirs, ours) || starts(ours, theirs)
    })
  })
  return near.length === 1 ? near[0][0] : undefined
}

export interface Hub {
  url: string
  links: { text: string; url: string }[]
}

/** Links to articles of a page: the text, or that of their picture. */
export function articleLinks($: CheerioAPI, root: string | AnyNode[] = 'body'): Hub['links'] {
  const base = typeof root === 'string' ? $(root) : $(root)
  return base
    .find('a[href]')
    .toArray()
    .flatMap((a) => {
      const url = game8Url($(a).attr('href'))
      const text = clean($(a).text()) || clean($(a).find('img').first().attr('alt'))
      return url && text ? [{ text, url }] : []
    })
}

/** The page of a game on Game8 with its links. Throws `notThere` when Game8 does not cover it. */
export async function game8Hub(
  game: AddedGameId,
  name: string,
  others: { id: string; name: string }[]
): Promise<Hub> {
  const folder = findFolder(await getPage(GAME8), name, slugOf(game), others)
  if (!folder) throw notThere(name, GAME8)
  const url = `${GAME8}/${folder}`
  const html = await getPage(url)
  requireWholePage('Game8', html)
  const mine = `/games/${folder}/`.toLowerCase()
  return {
    url,
    links: articleLinks(loadPage(html)).filter((l) => l.url.toLowerCase().includes(mine))
  }
}

/** The article most of the links with such a text lead to; the first of the page among equals. */
export function mostLinked(links: Hub['links'], is: (text: string) => boolean): string | undefined {
  const votes = new Map<string, number>()
  for (const l of links) if (is(l.text)) votes.set(l.url, (votes.get(l.url) ?? 0) + 1)
  return [...votes].reduce<[string, number] | undefined>(
    (best, v) => (!best || v[1] > best[1] ? v : best),
    undefined
  )?.[0]
}

const CHARACTER = 'characters?|heroe?s?|trainees?|units?|operators?|students?|agents?|resonators?'
export const isTierLink = (text: string): boolean =>
  /tier list/i.test(text) &&
  !/maker|reroll|weapon|artifact|support card|skill|echo|\barcs?\b|explor|all tier|memor|equip/i.test(
    text
  ) &&
  (new RegExp(`\\b(?:${CHARACTER})\\b`, 'i').test(text) || /^(?:best )?tier lists?$/i.test(text))
export const isBuildsLink = (text: string): boolean =>
  /^(?:(?:all|best|list of) )*(?:(?:character|hero|unit|trainee)s? )?(?:best )?builds(?: list)?$/i.test(
    text
  )
export const isCodesLink = (text: string): boolean =>
  /\bcodes?\b/i.test(text) &&
  !/livestream|error|friend|\d/i.test(text) &&
  /^(?:codes?|.*(?:redeem|coupon|gift|active) codes?.*|.* codes list)$/i.test(text)
