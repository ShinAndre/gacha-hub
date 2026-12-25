import { loadPage } from '../load-page'
import { requireWholePage } from '../page-date'
import { clean } from '../tier-label'
import { game8Url } from '../builds/shared'

/** What the page of all the builds says about a resonator. */
export interface ListedResonator {
  name: string
  rarity: number
  element: string
  weapon: string
  /** page of the build */
  url: string
}

const ELEMENTS = ['Aero', 'Electro', 'Fusion', 'Glacio', 'Havoc', 'Spectro']
/** Weapons as Game8 writes them -> as the game does. */
const WEAPONS: Record<string, string> = {
  Broadblade: 'Broadblade',
  Sword: 'Sword',
  Pistol: 'Pistols',
  Pistols: 'Pistols',
  Gauntlet: 'Gauntlets',
  Gauntlets: 'Gauntlets',
  Rectifier: 'Rectifier'
}
/** Resonators that may be written badly before the page is no longer believed. */
const MAX_UNREAD = 2

/**
 * Game8 page "Character Builds List" of Wuthering Waves: under "5-Star Character Builds" and "4-Star Character Builds" a
 * title and a table for each resonator, with the link to its page and the pictures of attribute and weapon.
 */
export function parseWwList(html: string, min: number): ListedResonator[] {
  requireWholePage('Game8', html)
  const $ = loadPage(html)
  const found = new Map<string, ListedResonator>()
  const unread: string[] = []
  let rarity = 0
  $('h2, h3').each((_, h) => {
    const title = clean($(h).text())
    if (h.tagName === 'h2') {
      rarity = Number(/^(\d)-Star Character Builds$/i.exec(title)?.[1] ?? 0)
      return
    }
    const name = /^(.+?) Best Builds?$/i.exec(title)?.[1]
    if (!rarity || !name) return
    const link = $(h).nextAll('table').first().find('td a').first()
    const url = game8Url(link.attr('href'))
    const words = link
      .closest('td')
      .find('img')
      .toArray()
      .map((i) => clean($(i).attr('alt') ?? '').replace(/^.* - /, ''))
    const element = words.find((w) => ELEMENTS.includes(w))
    const weapon = words.map((w) => WEAPONS[w]).find(Boolean)
    if (url && element && weapon) found.set(name, { name, rarity, element, weapon, url })
    else unread.push(name)
  })
  if (found.size < min || unread.length > MAX_UNREAD)
    throw new Error(
      `Game8: ${found.size} resonators in the list, expected at least ${min}; not read: ${unread.join(', ') || 'none'} (layout changed?)`
    )
  if (unread.length > 0) console.warn(`Game8: resonators not read: ${unread.join(', ')}`)
  return [...found.values()]
}

/** The four forms of the main character: other attributes, builds and materials, one resonator. */
export const isRover = (name: string): boolean => /^Rover\b/.test(name)
export const ROVERS = ['rover-aero', 'rover-electro', 'rover-havoc', 'rover-spectro'] as const
