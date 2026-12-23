import * as cheerio from 'cheerio'
import { GAME_DATA } from '../../shared/game-data'
import type { GameId, TierList } from '../../shared/types'
import { readPageDate, requireEntries, requireWholePage } from './page-date'
import { clean, distinctNames, isTier, orderTiers, requireNames } from './tier-label'

const SOURCE = 'PocketGamer'

/**
 * Tier in the heading of a section: "1 S Tier - the Proteges", "Honourable mention tier/A- tier", "3 B/C tier".
 * Any readable tier counts, also one that is not on the scale of the game (see orderTiers). Undefined without one:
 * what is under the heading belongs to skipNotes.
 */
export function headingTier(heading: string): string | undefined {
  const label = /(?:^|[\s/])([A-Z]+[+-]?(?:\/[A-Z]+[+-]?)*) [Tt]ier\b/.exec(heading)?.[1]
  return label?.split('/').every(isTier) ? label : undefined
}

/** Date and version a page of the site declares. Only the text after "Updated on" is read: the pages are long. */
export function pocketgamerFacts(html: string): Pick<TierList, 'sourceUpdated' | 'version'> {
  const sourceUpdated = readPageDate(html)
  const version = [...html.matchAll(/Updated on/gi)]
    .map(({ index }) => clean(cheerio.load(html.slice(index, index + 400)).text()))
    .map((text) => /^Updated on[^.]{0,60}?Version:?\s*(\d+(?:\.\d+)+)/i.exec(text)?.[1])
    .find(Boolean)
  return { ...(sourceUpdated ? { sourceUpdated } : {}), ...(version ? { version } : {}) }
}

/**
 * List of a page of the site. Throws when the page is cut off, or when the list has fewer than `min` different names
 * or too many without a name.
 */
export function pocketgamerList(
  game: GameId,
  html: string,
  { sourceUrl, modes, min }: { sourceUrl: string; modes: TierList['modes']; min: number }
): TierList {
  requireWholePage(SOURCE, html)
  requireNames(SOURCE, modes)
  requireEntries(SOURCE, distinctNames(modes.flatMap((m) => m.entries)), min)
  return { source: SOURCE, sourceUrl, modes: orderTiers(game, SOURCE, modes), ...pocketgamerFacts(html) }
}

/**
 * For a page with one section per tier: throws when a tier of the scale has none, because a section was lost. A tier
 * that is not on the scale can stand in for one: the site may have given it another name.
 */
export function requireAllTiers(game: GameId, tiers: string[]): void {
  const scale = Object.keys(GAME_DATA[game].scales[SOURCE])
  const lost = scale.filter((t) => !tiers.includes(t))
  const others = new Set(tiers.filter((t) => !scale.includes(t))).size
  if (lost.length > others) throw new Error(`${SOURCE}: no section for tier "${lost[0]}" (layout changed?)`)
}
