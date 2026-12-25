import type { AnyNode, Element } from 'domhandler'
import type { TierEntry, TierList } from '../../shared/types'
import { charactersIn, type KnownNames } from './known-names'
import {
  clean,
  isTier,
  MISSING_NAME,
  requireEmptyTier,
  requireNames,
  requireTier,
  requireClosed,
  skipNotes,
  type AcceptNote
} from './tier-label'
import { loadPage } from './load-page'

export interface Game8Table {
  /** matches the text of the first row, e.g. "Tier Agents" */
  header: RegExp
  mode: string
  nameFromAlt: (alt: string) => string
  /** name of the tab it is in, on a page whose tables all begin alike */
  tab?: string
  /** title of the only column that counts, in a table with more than one list */
  column?: string
}

/** "SS Tier", "A Rank" and "A Rank Icon" are "SS" and "A"; "Tier 1+" is "T1+". */
const tierLabel = (s: string): string =>
  s
    .replace(/\s*Icon$/i, '')
    .replace(/\s*(Tier|Rank)$/i, '')
    .replace(/^Tier\s*(?=\d)/i, 'T')
    .trim()

/**
 * Tier tables of a Game8 page, one mode per table: a row per tier, its label in the `th` (a picture whose alt says
 * the tier, or text), the characters as pictures. The first table with that header and with characters counts; with
 * the roster (`known`) at least one of them must be a known one.
 * Throws when a mode has none, when a row with characters has no readable tier or a tier has a blank cell, and when
 * requireClosed, requireNames or, for the rows of text, skipNotes does.
 * No sourceIcon: the pictures are on img.game8.co (see isBlockedImage).
 */
export function readGame8Tables(
  html: string,
  tables: Game8Table[],
  known?: KnownNames,
  acceptNote?: AcceptNote
): TierList['modes'] {
  const $ = loadPage(html, { sourceCodeLocationInfo: true })
  const idsIn = (name: string): Set<string> => (known ? charactersIn(name, known) : new Set())
  const rowsOf = (table: Element): Element[] => $(table).find('tr').toArray().slice(1)

  const altOf = (img: AnyNode, { nameFromAlt }: Game8Table): string =>
    clean(nameFromAlt(clean($(img).attr('alt'))))

  /**
   * Names in the cells of a row. A link is every known character among its pictures or, without one, its first
   * picture with a text. A picture without a link is one too, but next to links only if known: others are badges.
   */
  const namesIn = (cells: Element[], spec: Game8Table): string[] =>
    cells.flatMap((cell) => {
      const links = new Map<AnyNode, string[]>()
      for (const img of $(cell).find('img').toArray()) {
        const link = $(img).closest('a')[0] ?? img
        links.set(link, [...(links.get(link) ?? []), altOf(img, spec)])
      }
      const hasLinks = $(cell).find('a img').length > 0
      return [...links].flatMap(([link, names]) => {
        const byId = new Map<string, string>()
        for (const name of names)
          for (const id of idsIn(name)) if (!byId.has(id)) byId.set(id, name)
        if (byId.size > 0) return [...new Set(byId.values())]
        if (known && hasLinks && $(link).is('img')) {
          console.warn(
            `Game8: picture "${names[0]}" without a link skipped, it is no known character`
          )
          return []
        }
        return [names.find(Boolean) ?? MISSING_NAME]
      })
    })

  const unread: string[][] = []
  const read = (table: Element, spec: Game8Table): TierList['modes'][number] => {
    const tiers: string[] = []
    const entries: TierEntry[] = []
    // the first cell of a row is that of the tier, also in the row of the titles
    const titles = $(table).find('tr').first().children().toArray()
    const at = titles.findIndex((c) => clean($(c).text()) === spec.column) - 1
    for (const row of rowsOf(table)) {
      const th = $(row).children('th').first()
      // Next to a picture the text can be something else: Endfield has "SS Tier" as picture and "Tier 1" as text.
      const picture = th.find('img')
      const label = tierLabel(clean(picture.length > 0 ? picture.attr('alt') : th.text()))
      const all = $(row).children('td').toArray()
      const cells = spec.column ? all.slice(at, at + 1) : all
      const names = namesIn(cells, spec)
      if (names.length === 0) {
        if (isTier(label)) requireEmptyTier('Game8', label, $(cells).text())
        else unread.push([label, ...cells.map((c) => $(c).text())])
        continue
      }
      const tier = requireTier('Game8', label)
      if (!tiers.includes(tier)) tiers.push(tier)
      entries.push(...names.map((sourceName) => ({ characterId: null, sourceName, tier })))
    }
    return { mode: spec.mode, tiers, entries }
  }

  const headOf = (table: Element): string =>
    clean(
      $(table)
        .find('tr')
        .first()
        .children()
        .toArray()
        .map((c) => $(c).text())
        .join(' ')
    )
  const tabOf = (table: Element): string => {
    const panel = $(table).closest('.a-tabPanel')
    const tabs = panel.closest('.a-tabContainer').children('.a-tabs').children('.a-tab')
    return clean(tabs.eq(panel.index()).text())
  }
  const modes = tables.map((spec) => {
    const table = $('table')
      .toArray()
      .filter((t) => spec.header.test(headOf(t)) && (!spec.tab || tabOf(t) === spec.tab))
      .find((t) =>
        $(rowsOf(t))
          .find('td img')
          .toArray()
          .some((img) => !known || idsIn(altOf(img, spec)).size > 0)
      )
    if (!table)
      throw new Error(`Game8: no characters for "${spec.mode}" in the tier list (layout changed?)`)
    requireClosed('Game8', table)
    return read(table, spec)
  })
  requireNames('Game8', modes)
  // Characters are pictures here: without the roster a text is only logged.
  skipNotes(
    'Game8',
    unread,
    modes.flatMap((m) => m.entries),
    known ?? new Map(),
    acceptNote
  )
  return modes
}
