import * as cheerio from 'cheerio'
import { GAME_DATA } from '../../shared/game-data'
import type { GameId, TierList } from '../../shared/types'
import { readPageDate, requireEntries } from './page-date'
import { clean, distinctNames, orderTiers, requireNames } from './tier-label'

const SOURCE = 'PocketGamer'

/**
 * Tier in the heading of a section: "1 S Tier - the Proteges", "Honourable mention tier/A- tier", "3 B/C tier".
 * Undefined when it is not on the scale of the game: what is under it belongs to skipNotes.
 */
export function headingTier(game: GameId, heading: string): string | undefined {
  const tier = /(?:^|[\s/])([A-Z][+-]?(?:\/[A-Z][+-]?)*) [Tt]ier\b/.exec(heading)?.[1]
  return tier && Object.hasOwn(GAME_DATA[game].scales[SOURCE], tier) ? tier : undefined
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

/** List of a page of the site. Throws when it has fewer than `min` different names or too many without a name. */
export function pocketgamerList(
  game: GameId,
  html: string,
  { sourceUrl, modes, min }: { sourceUrl: string; modes: TierList['modes']; min: number }
): TierList {
  requireNames(SOURCE, modes)
  requireEntries(SOURCE, distinctNames(modes.flatMap((m) => m.entries)), min)
  return { source: SOURCE, sourceUrl, modes: orderTiers(game, SOURCE, modes), ...pocketgamerFacts(html) }
}

/** For a page with one section per tier: throws when a tier of the scale has none, because a section was lost. */
export function requireAllTiers(game: GameId, tiers: string[]): void {
  const lost = Object.keys(GAME_DATA[game].scales[SOURCE]).find((t) => !tiers.includes(t))
  if (lost) throw new Error(`${SOURCE}: no section for tier "${lost}" (layout changed?)`)
}
