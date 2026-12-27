import type * as cheerio from 'cheerio'
import type { Element } from 'domhandler'
import type { Announced, BannerReport } from '../../../shared/banners'
import { nameKey } from '../../../shared/names'
import { BannerReportSchema } from '../../../shared/schemas'
import type { GameId } from '../../../shared/types'
import { fetchText } from '../../http'
import { clean, endOfDay } from '../codes-shared'
import { loadPage } from '../load-page'
import { readPageDate, requireWholePage } from '../page-date'
import type { Provider } from '../types'

const SOURCE = 'Game8'
/** "Hearthlorn in Phase 2 of Version 5.0", "Hugie Releases in 3.5", "Warfarin Possibly Releasing in Version 2.0" */
const ONE =
  /^(.+?) (?:(?:(?:Possibly |Likely )?Releas(?:es|ing)|Available|Likely Playable) )?in (?:Phase (\d) of )?(?:Version )?(\d+\.\d+)$/
/** "Five More Characters in Version 4.1+", "4 New Combatants and Partners", "New Characters in Season 3" */
const SEVERAL = /\b(?:new|more|other)\b.*\b(?:characters|combatants|agents|operators)\b/i
/** Someone seen in a trailer whose name nobody knows. */
const NAMELESS = /\bunknown\b|\bgirl\b|\bboy\b|\(likely\)|^other\b|^-?$/i
/** What the makers of the pages write about a character, in the order it is shown. */
const FACTS = ['Rarity', 'Element', 'Attribute', 'Path', 'Specialty', 'Class', 'Weapon', 'Faction']
const DATE = /\b([A-Z][a-z]+ \d{1,2}, \d{4})\b/

const day = (text: string | undefined): string | undefined => {
  // "Febuary 24, 2027" is on a page of December 2026
  const date = text && DATE.exec(text)?.[1].replace(/^Febuary/, 'February')
  return date ? endOfDay(date)?.slice(0, 10) : undefined
}

/** The characters to come on a page of Game8 about them, with what it says of each. */
export function parseUpcoming(html: string, link: string): Announced[] {
  requireWholePage(SOURCE, html)
  const $ = loadPage(html)
  const root = $('.archive-style-wrapper')
  const text = (e: cheerio.Cheerio<Element>): string => clean(e.text())
  const found = new Map<string, Announced>()
  const add = (name: string, more: Omit<Announced, 'name' | 'link'>): void => {
    const own = clean(name).replace(/^["“](.*)["”]$/, '$1')
    if (own.length > 40 || NAMELESS.test(own)) return
    const known = found.get(nameKey(own))
    found.set(nameKey(own), { ...known, ...more, name: own, link })
  }

  /** The labels of a table and what stands beside them, or under them when a row has labels only. */
  const factsOf = (table: cheerio.Cheerio<Element>): string | undefined => {
    const facts = new Map<string, string>()
    let above: string[] = []
    for (const tr of table.find('tr').toArray()) {
      const [heads, cells] = [$(tr).children('th'), $(tr).children('td')]
      if (heads.length === 1 && cells.length > 0) facts.set(text(heads), text(cells.last()))
      else if (heads.length > 1) above = heads.toArray().map((h) => text($(h)))
      else if (above.length === cells.length)
        above.forEach((label, i) => facts.set(label, text(cells.eq(i))))
    }
    const own = FACTS.flatMap((label) => facts.get(label) || [])
    return own.length > 0 ? own.join(' · ') : undefined
  }

  let wanted = false
  let section = false
  for (const head of root.find('h2, h3, h4').toArray()) {
    const title = text($(head))
    if (head.tagName === 'h2') {
      wanted = /\bupcoming\b/i.test(title)
      section ||= wanted
      continue
    }
    if (!wanted || /\bcurrent/i.test(title)) continue
    const body = $(head).nextUntil('h2, h3, h4')
    const tables = body.filter('table').add(body.find('table'))
    const words = text(body.filter('p').first())
    const one = ONE.exec(title)
    if (one && !SEVERAL.test(title)) {
      const facts = factsOf(tables.first())
      const expected = day(words)
      const version = one[2] ? `${one[3]}, phase ${one[2]}` : one[3]
      add(one[1], { version, ...(facts ? { facts } : {}), ...(expected ? { expected } : {}) })
      continue
    }
    // a table of the days of many: name, version, day
    for (const tr of tables.find('tr').toArray()) {
      const cells = $(tr)
        .children('td')
        .toArray()
        .map((c) => text($(c)))
      const expected = cells.length === 3 ? day(cells[2]) : undefined
      if (expected && /^\d+\.\d+$/.test(cells[1])) add(cells[0], { version: cells[1], expected })
    }
    if (!SEVERAL.test(title)) continue
    const version = /\bVersion (\d+\.\d+ to \d+\.\d+)/.exec(words)?.[1]
    for (const cell of tables.find('td').toArray()) {
      const info = text($(cell).next('td'))
      const own = text($(cell))
      if (/Release Date:|Gender:/.test(own) || !$(cell).find('img').length) continue
      const known = /Release Date:|Gender:/.test(info)
      const expected = known ? day(info) : undefined
      const facts = known
        ? ['Class', 'Attribute']
            .flatMap((l) => new RegExp(`${l} ?: ([A-Z][a-z]+)`).exec(info)?.[1] ?? [])
            .join(' · ')
        : ''
      add(own, {
        ...(version ? { version } : {}),
        ...(expected ? { expected } : {}),
        ...(facts ? { facts } : {})
      })
    }
  }
  if (!section) throw new Error(`${SOURCE}: no part about upcoming characters (layout changed?)`)
  return [...found.values()]
}

export function game8Banners(game: GameId, page: string): Provider<BannerReport> {
  const sourceUrl = `https://game8.co/games/${page}`
  return {
    id: `${game}.banners.game8`,
    game,
    kind: 'banners',
    label: SOURCE,
    sourceUrl,
    schema: BannerReportSchema,
    fetch: async () => {
      const html = await fetchText(sourceUrl)
      const sourceUpdated = readPageDate(html)
      return {
        source: SOURCE,
        ...(sourceUpdated ? { sourceUpdated } : {}),
        banners: [],
        past: [],
        announced: parseUpcoming(html, sourceUrl)
      }
    }
  }
}
