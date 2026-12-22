import * as cheerio from 'cheerio'
import type { TierEntry, TierList } from '../../shared/types'
import { MISSING_NAME, requireNames, requireTier } from './tier-label'

export interface Game8Table {
  /** matches the text of the first row, e.g. "Tier Agents" */
  header: RegExp
  mode: string
  nameFromAlt: (alt: string) => string
}

const clean = (s: string | undefined): string => (s ?? '').replace(/\s+/g, ' ').trim()

/** "SS Tier" and "A Rank" are "SS" and "A"; "Tier 1+" is "T1+". */
const tierLabel = (s: string): string => s.replace(/\s*(Tier|Rank)$/i, '').replace(/^Tier\s*(?=\d)/i, 'T').trim()

/**
 * Tier tables of a Game8 page, one mode per table: a row per tier, its label in the `th` (a picture whose alt says
 * the tier, or text), the characters as linked pictures. The first table with that header and with characters counts.
 * Throws when a mode has none, when a row with characters has no readable tier, or when requireNames does.
 * No sourceIcon: the pictures are on img.game8.co (see isBlockedImage).
 */
export function readGame8Tables(html: string, tables: Game8Table[]): TierList['modes'] {
  const $ = cheerio.load(html)
  const found = $('table')
    .toArray()
    .map((table) => {
      const rows = $(table).find('tr').toArray()
      const cells = $(rows[0]).children().toArray()
      return { rows, head: clean(cells.map((c) => $(c).text()).join(' ')) }
    })

  const read = (rows: (typeof found)[number]['rows'], { mode, nameFromAlt }: Game8Table): TierList['modes'][number] => {
    const tiers: string[] = []
    const entries: TierEntry[] = []
    for (const row of rows.slice(1)) {
      const th = $(row).children('th').first()
      const names = $(row)
        .find('td a img')
        .toArray()
        .map((img) => clean(nameFromAlt(clean($(img).attr('alt')))) || MISSING_NAME)
      if (names.length === 0) continue
      // Next to a picture the text can be something else: Endfield has "SS Tier" as picture and "Tier 1" as text.
      const picture = th.find('img')
      const tier = requireTier('Game8', tierLabel(clean(picture.length > 0 ? picture.attr('alt') : th.text())))
      if (!tiers.includes(tier)) tiers.push(tier)
      entries.push(...names.map((sourceName) => ({ characterId: null, sourceName, tier })))
    }
    return { mode, tiers, entries }
  }

  const modes = tables.map((spec) => {
    for (const { head, rows } of found) {
      if (!spec.header.test(head)) continue
      const mode = read(rows, spec)
      if (mode.entries.length > 0) return mode
    }
    throw new Error(`Game8: no characters for "${spec.mode}" in the tier list (layout changed?)`)
  })
  requireNames('Game8', modes)
  return modes
}
