import { GAME_DATA } from '../../shared/game-data'
import type { GameId, TierList } from '../../shared/types'
import { readPageDate, requireEntries, requireWholePage } from './page-date'
import {
  clean,
  distinctNames,
  isTier,
  orderTiers,
  RefusedError,
  requireNames,
  type AcceptNote
} from './tier-label'
import { loadPage } from './load-page'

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

/** The real pages say it once. */
const MAX_UPDATED_ON = 20

/** Date and version a page of the site declares. Only the text after "Updated on" is read: the pages are long. */
export function pocketgamerFacts(html: string): Pick<TierList, 'sourceUpdated' | 'version'> {
  const sourceUpdated = readPageDate(html)
  const places: number[] = []
  for (const { index } of html.matchAll(/Updated on/gi))
    if (places.push(index) === MAX_UPDATED_ON) break
  const version = places
    .map((index) => clean(loadPage(html.slice(index, index + 400)).text()))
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
  return {
    source: SOURCE,
    sourceUrl,
    modes: orderTiers(game, SOURCE, modes),
    ...pocketgamerFacts(html)
  }
}

/**
 * For a page with one section per tier: refuses it when a tier of the scale has none, because a section was lost, until
 * `acceptNote` lets it through. A heading for two tiers ("B/C") stands for both, and two headings for one of the scale.
 * Any other tier that is not on the scale can stand in for a lost one: the site may have given it another name.
 */
export function requireAllTiers(
  game: GameId,
  tiers: string[],
  acceptNote: AcceptNote = () => false
): void {
  const scale = Object.keys(GAME_DATA[game].scales[SOURCE])
  const partsOf = (tier: string): string[] => tier.split('/')
  const onPage = new Set(tiers.flatMap(partsOf))
  const isThere = (tier: string): boolean => partsOf(tier).every((part) => onPage.has(part))
  const found = new Set(scale.filter(isThere).flatMap(partsOf))
  const others = tiers.filter((t) => !partsOf(t).some((part) => found.has(part))).length
  const lost = scale.filter((t) => !isThere(t))
  if (lost.length <= others) return
  for (const tier of lost) {
    const note = `no section for tier "${tier}"`
    if (!acceptNote(note.toLowerCase()))
      throw new RefusedError(`${SOURCE}: ${note} (layout changed?)`)
    console.warn(`${SOURCE}: ${note}, accepted`)
  }
}
