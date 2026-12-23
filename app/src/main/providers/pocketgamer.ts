import * as cheerio from 'cheerio'
import { GAME_DATA } from '../../shared/game-data'
import type { GameId, TierEntry, TierList } from '../../shared/types'
import { readPageDate, requireEntries } from './page-date'
import { distinctNames, orderTiers, requireWholeTables } from './strict-list'
import { requireNames } from './tier-label'

const SOURCE = 'PocketGamer'

export const clean = (s: string): string => s.replace(/\s+/g, ' ').trim()

/**
 * Tier in the heading of a section: "1 S Tier - the Proteges", "Honourable mention tier/A- tier", "3 B/C tier".
 * Throws when it is not on the scale of the game: its characters would be lost or end up under a wrong tier.
 */
export function headingTier(game: GameId, heading: string): string {
  const tier = /(?:^|[\s/])([A-Z][+-]?(?:\/[A-Z][+-]?)*) [Tt]ier\b/.exec(heading)?.[1]
  if (!tier || !Object.hasOwn(GAME_DATA[game].scales[SOURCE], tier))
    throw new Error(`${SOURCE}: characters under "${heading.slice(0, 40)}", which is no known tier (layout changed?)`)
  return tier
}

/** The one list of a page. Throws when it has fewer than `min` different names or a table that is not closed. */
export function pocketgamerList(
  game: GameId,
  html: string,
  { sourceUrl, tiers, entries, min }: { sourceUrl: string; tiers: string[]; entries: TierEntry[]; min: number }
): TierList {
  requireWholeTables(SOURCE, html)
  const modes = orderTiers(game, SOURCE, [{ mode: 'Overall', tiers, entries }])
  requireEntries(SOURCE, distinctNames(entries), min)
  requireNames(SOURCE, modes)
  const sourceUpdated = readPageDate(html)
  const text = clean(cheerio.load(html)('body').text())
  const version = /Updated on[^.]{0,60}?Version:?\s*(\d+(?:\.\d+)+)/i.exec(text)?.[1]
  return {
    source: SOURCE,
    sourceUrl,
    modes,
    ...(sourceUpdated ? { sourceUpdated } : {}),
    ...(version ? { version } : {})
  }
}

/** For a page with one section per tier: throws when a tier of the scale has none, because a section was lost. */
export function requireAllTiers(game: GameId, tiers: string[]): void {
  const lost = Object.keys(GAME_DATA[game].scales[SOURCE]).find((t) => !tiers.includes(t))
  if (lost) throw new Error(`${SOURCE}: no section for tier "${lost}" (layout changed?)`)
}
