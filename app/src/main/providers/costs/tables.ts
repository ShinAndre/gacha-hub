import type { CheerioAPI } from 'cheerio'
import type { AnyNode } from 'domhandler'
import type { CostItem, CostPart } from '../../../shared/costs'
import { clean } from '../tier-label'

/** "1,600" -> 1600; throws when it is no number. */
export function toCount(text: string): number {
  const digits = text.replace(/,/g, '').trim()
  if (!/^\d+$/.test(digits)) throw new Error(`"${text}" is no amount (format changed?)`)
  return Number(digits)
}

/** A part with nothing in it is a page that changed. */
export function costPart(name: string, items: CostItem[], copies?: true): CostPart {
  if (items.length === 0) throw new Error(`no costs for "${name}" (format changed?)`)
  return { name, items, ...(copies ? { copies } : {}) }
}

export interface Row {
  /** the first cell */
  key: string
  /** the others, by the name of their column */
  cells: Record<string, string>
}

/** Rows of a list of gacha.gg: every cell but the first says the name of its column. */
export function rowsOf($: CheerioAPI, list: AnyNode | undefined): Row[] {
  return $(list ? [list] : [])
    .children('li')
    .toArray()
    .map((li) => {
      const [first, ...others] = $(li).children('span').toArray()
      const cells: Record<string, string> = {}
      for (const cell of others) {
        const label = $(cell).children('.text-muted').first()
        const name = clean(label.text()).replace(/:$/, '')
        const all = clean($(cell).text())
        if (name) cells[name] = all.slice(clean(label.text()).length).trim()
      }
      return { key: clean($(first ? [first] : []).text()), cells }
    })
}

/** The list under a title: a heading of the page, or the title of a box that opens. */
export function tableUnder($: CheerioAPI, title: RegExp): Row[] {
  const heading = $('h2, h3, summary')
    .filter((_, h) => title.test(clean($(h).text())))
    .first()
  // the heading is alone in its bar, and the list comes after it
  let at = heading.is('summary') ? heading : heading.parent()
  for (let i = 0; i < 4; i++) {
    at = at.next()
    if (at.find('h2').length > 0 || at.is('h2')) break
    const rows = rowsOf($, at.find('ul').get(0))
    if (rows.length > 0) return rows
  }
  throw new Error(`no table "${title.source}" on the page (layout changed?)`)
}
