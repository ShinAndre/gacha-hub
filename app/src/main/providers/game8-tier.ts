import * as cheerio from 'cheerio'
import type { TierEntry, TierList } from '../../shared/types'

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
 * the tier, or text), the characters as linked pictures. The first table with that header and with characters counts;
 * a mode without one is left out. No sourceIcon: the pictures are on img.game8.co (see isBlockedImage).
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
      const tier = tierLabel(clean(th.find('img').attr('alt')) || clean(th.text()))
      if (!tier) continue
      for (const img of $(row).find('td a img').toArray()) {
        const sourceName = clean(nameFromAlt(clean($(img).attr('alt'))))
        if (!sourceName) continue
        if (!tiers.includes(tier)) tiers.push(tier)
        entries.push({ characterId: null, sourceName, tier })
      }
    }
    return { mode, tiers, entries }
  }

  return tables.flatMap((spec) => {
    const modes = found.filter((t) => spec.header.test(t.head)).map((t) => read(t.rows, spec))
    return modes.find((m) => m.entries.length > 0) ?? []
  })
}
