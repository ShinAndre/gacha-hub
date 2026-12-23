import * as cheerio from 'cheerio'
import type { TierEntry, TierList } from '../../shared/types'
import { charactersIn, type KnownNames } from './known-names'
import { isTier, MISSING_NAME, requireEmptyTier, requireNames, requireTier, requireWholeTables } from './tier-label'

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
 * the tier, or text), the characters as pictures, one per link or without a link. The first table with that header and with characters counts.
 * Throws when a mode has none, when a row with characters has no readable tier or a tier has a blank cell, and when
 * requireWholeTables or requireNames does.
 * No sourceIcon: the pictures are on img.game8.co (see isBlockedImage).
 */
export function readGame8Tables(html: string, tables: Game8Table[], known?: KnownNames): TierList['modes'] {
  requireWholeTables('Game8', html)
  const $ = cheerio.load(html)
  /** The name of a link: its first picture that names a known character, else its first with a text (not a "NEW" badge). */
  const namesIn = (row: (typeof found)[number]['rows'][number], nameFromAlt: Game8Table['nameFromAlt']): string[] => {
    const links = new Map<unknown, string[]>()
    for (const img of $(row).find('td img').toArray()) {
      const link = $(img).closest('a')[0] ?? img
      links.set(link, [...(links.get(link) ?? []), clean(nameFromAlt(clean($(img).attr('alt'))))])
    }
    return [...links.values()].map(
      (names) => names.find((n) => known && charactersIn(n, known).size > 0) ?? names.find(Boolean) ?? MISSING_NAME
    )
  }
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
      // Next to a picture the text can be something else: Endfield has "SS Tier" as picture and "Tier 1" as text.
      const picture = th.find('img')
      const label = tierLabel(clean(picture.length > 0 ? picture.attr('alt') : th.text()))
      const names = namesIn(row, nameFromAlt)
      if (names.length === 0) {
        if (isTier(label)) requireEmptyTier('Game8', label, $(row).children('td').text())
        continue
      }
      const tier = requireTier('Game8', label)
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
