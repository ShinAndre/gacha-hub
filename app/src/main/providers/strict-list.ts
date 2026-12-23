import * as cheerio from 'cheerio'
import { normalizeName } from '../../shared/names'
import { tierOrdinal } from '../../shared/tiers'
import type { GameId, TierEntry, TierList } from '../../shared/types'
import type { Game8Table } from './game8-tier'
import { MISSING_NAME } from './tier-label'

/** Characters with a name, each counted once: what the minimum of a list is about. */
export const distinctNames = (entries: TierEntry[]): number =>
  new Set(entries.filter((e) => e.sourceName !== MISSING_NAME).map((e) => normalizeName(e.sourceName))).size

/** For a tier without characters: a dash says so, a blank cell or other text means that they could not be read. */
export function requireEmptyTier(source: string, tier: string, cell: string): void {
  if (/^[-–—]+$/.test(cell.replace(/\s/g, ''))) return
  const what = cell.trim() ? 'text instead of characters' : 'a blank cell'
  throw new Error(`${source}: tier "${tier}" has ${what} (layout changed?)`)
}

/** Throws when a table of the page is not closed: the page was cut off, or its rows are not where they seem. */
export function requireWholeTables(source: string, html: string): void {
  const page = html.replace(/<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>/gi, '')
  const [open, closed] = [/<table[\s>]/gi, /<\/table\s*>/gi].map((tag) => page.match(tag)?.length ?? 0)
  if (open !== closed) throw new Error(`${source}: ${open} tables opened, ${closed} closed (page cut off?)`)
}

/** Tiers of every mode from the best to the worst on the scale of the source; unknown ones last. */
export function orderTiers(game: GameId, source: string, modes: TierList['modes']): TierList['modes'] {
  const level = (tier: string): number => tierOrdinal(game, source, tier) ?? -1
  return modes.map((m) => ({ ...m, tiers: [...m.tiers].sort((a, b) => level(b) - level(a)) }))
}

/**
 * A Game8 page made ready for readGame8Tables: one picture per link, the first with a text (others can be badges).
 * Throws when a table is not closed, or when a row of the given tables has a label but no characters.
 */
export function prepareGame8Page(html: string, tables: Game8Table[]): string {
  requireWholeTables('Game8', html)
  const $ = cheerio.load(html)
  for (const link of $('td a').toArray()) {
    const pictures = $(link).find('img').toArray()
    const named = pictures.find((img) => $(img).attr('alt')?.trim()) ?? pictures[0]
    for (const img of pictures) if (img !== named) $(img).remove()
  }
  for (const table of $('table').toArray()) {
    const [head, ...rows] = $(table).find('tr').toArray()
    const title = $(head).children().toArray().map((c) => $(c).text()).join(' ').replace(/\s+/g, ' ').trim()
    if (!tables.some((t) => t.header.test(title))) continue
    for (const row of rows) {
      const th = $(row).children('th').first()
      const label = (th.find('img').attr('alt') ?? th.text()).trim()
      if (label && $(row).find('td a img').length === 0) requireEmptyTier('Game8', label, $(row).children('td').text())
    }
  }
  return $.html()
}
