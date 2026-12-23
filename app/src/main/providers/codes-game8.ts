import type * as cheerio from 'cheerio'
import type { Element } from 'domhandler'
import type { CodeReport } from '../../shared/codes'
import { CodeReportSchema } from '../../shared/schemas'
import type { GameId } from '../../shared/types'
import { fetchText } from '../http'
import {
  clean,
  endOfDay,
  endOfDayNear,
  isCode,
  requireCodes,
  saysNoCodes,
  type ActiveCode
} from './codes-shared'
import { loadPage } from './load-page'
import { readPageDate, requireWholePage } from './page-date'
import type { Provider } from './types'

const SOURCE_NAME = 'Game8'
/** the end is not known or there is none */
const NO_END = /^(?:TBA|TBD|N\/?A|unknown|none|never|permanent|-+)$/i
/** what a code says about its end */
const END = /\b(?:Expires|Duration|Valid until)\b:? *(.+)$/i

/** Lines of a cell: they end at a <br> or at a box, not where the page itself wraps its text. */
const lines = (cell: cheerio.Cheerio<Element>): string[] => {
  const c = cell.clone()
  c.find('br, div').after('<br>\u0001')
  return c
    .text()
    .split('\u0001')
    .map((l) => clean(l).replace(/^[•・]\s*/, ''))
    .filter(Boolean)
}

/**
 * End of a code: "Expires 12/31/2027", "Duration: December 19 - December 31", "Dec. 1 - 5, 2026". What it says in another way is
 * kept as `unread`, to be shown as it is.
 */
function readEnd(text: string, pageDate?: string): { expires?: string; unread?: string } {
  const said = END.exec(text)?.[1].trim()
  if (!said || NO_END.test(said)) return {}
  const s = said.replace(/\./g, '')
  const numbers = [...s.matchAll(/(\d{1,2}\/\d{1,2})\/(\d{4}|\d{2})\b/g)].map(([, day, y]) =>
    endOfDay(`${day}/${y.length === 2 ? `20${y}` : y}`)
  )
  const words = [
    ...s.matchAll(
      /([A-Za-z]{3,9}) (\d{1,2})(?!\d|:)(?:st|nd|rd|th)?(?:,? (\d{4}))?(?: ?[-–] ?(\d{1,2})(?!\d|:|\/)(?:st|nd|rd|th)?(?:,? (\d{4}))?)?/g
    )
  ].map(([, month, first, y1, last, y2]) => {
    const day = `${month} ${last ?? first}`
    const year = y2 ?? y1
    return year ? endOfDay(`${day}, ${year}`) : pageDate && endOfDayNear(day, pageDate)
  })
  const expires = [...numbers, ...words].filter(Boolean).at(-1)
  return expires ? { expires } : { unread: said }
}

/**
 * Game8 code page -> CodeReport. Its lists are the tables whose first column is "Code": those under a heading with
 * "Expired" are the expired ones. Throws when there is no list of active codes, so that the saved copy is kept.
 */
export function parseGame8Codes(html: string): CodeReport {
  requireWholePage(SOURCE_NAME, html)
  const $ = loadPage(html)
  const sourceUpdated = readPageDate(html)
  const active: ActiveCode[] = []
  const expired: string[] = []
  let tables = 0
  /** level of the heading "Expired ..." the page is under; its subheadings do not end it */
  let expiredFrom = 0
  /** "NEWYEAR2027 - Gold x100" under a heading about codes, on a page without tables of them */
  const listed: { past: boolean; code: ActiveCode }[] = []
  let aboutCodes = false
  $('h2, h3, h4, table, li').each((_, table) => {
    const level = Number(/^h(\d)$/.exec(table.tagName)?.[1] ?? 0)
    if (table.tagName === 'li') {
      const code = clean($(table).children('b').first().text())
      const said = /^\s*(\S+) [-–] (.+)$/.exec(clean($(table).text()))
      if (aboutCodes && said?.[1] === code && /^[A-Z\d_]{5,}$/.test(code) && isCode(code))
        listed.push({ past: expiredFrom > 0, code: { code, rewards: said[2] } })
      return
    }
    if (level) {
      aboutCodes = /\bcodes?\b/i.test($(table).text())
      if (/expired/i.test($(table).text())) expiredFrom ||= level
      else if (level <= expiredFrom) expiredFrom = 0
      return
    }
    const rows = $(table).find('tr')
    const title = clean(rows.first().children('th').first().text())
    // one column with the code above its rewards: Wuthering Waves
    const column = /^(?:All )?(Active|Expired) Codes?\b/i.exec(title)?.[1]
    // the same beside the day it was added: Persona 5: The Phantom X
    const beside = rows
      .first()
      .children('th')
      .toArray()
      .findIndex((th) => /^Codes? (?:&|and) Rewards?$/i.test(clean($(th).text())))
    const stacked = beside >= 0 || (column !== undefined && rows.first().children().length === 1)
    if (!stacked && !/^(?:Redeem )?Codes?$/i.test(title)) return
    const past = expiredFrom > 0 || (stacked && /expired/i.test(column ?? ''))
    if (!past) tables++
    rows.slice(1).each((__, row) => {
      const cells = $(row).children('td')
      const cell = cells.eq(Math.max(0, beside)).clone()
      const field = cell.find('input').first().attr('value')
      if (stacked) {
        const code = clean(field ?? cell.find('b').first().text())
        if (!field) cell.find('b').first().remove()
        cell.find('.a-clipboard__container, hr').remove()
        if (!isCode(code)) return
        if (past) expired.push(code)
        else active.push({ code, rewards: lines(cell).join(', ') })
        return
      }
      const link = clean(cell.children('a').first().text())
      cell.find('.a-clipboard__container, a').remove()
      // alone in the cell, a link is the code itself: it leads to where it is redeemed
      const words = clean(cell.text()) || (field === undefined ? link : '')
      const code = clean(field ?? words.split(' ')[0])
      const text = clean(words.startsWith(code) ? words.slice(code.length) : words)
      if (!isCode(code)) return
      if (past || /\bExpired\b/i.test(text)) {
        expired.push(code)
        return
      }
      // what is left beside the code: "(Asia Server)", "Only for PC Users"
      const { expires, unread } = readEnd(text, sourceUpdated)
      const note = (unread ? text : text.replace(END, '')).replace(/^\((.*)\)$/, '$1')
      const rewards = lines(cells.eq(1)).join(', ')
      active.push({
        code,
        rewards: note.trim() ? `${rewards} (${clean(note).replace(/[()]/g, '')})` : rewards,
        ...(expires ? { expires } : {})
      })
    })
  })
  if (tables === 0)
    for (const { past, code } of listed) {
      if (past) expired.push(code.code)
      else active.push(code)
    }
  const heading = $('h2, h3')
    .filter((_, h) => /active/i.test($(h).text()) && !/expired/i.test($(h).text()))
    .last()
  requireCodes(
    SOURCE_NAME,
    active,
    tables === 0 && saysNoCodes(clean(heading.nextUntil('h2, h3').text()))
  )
  return { source: SOURCE_NAME, active, expired, ...(sourceUpdated ? { sourceUpdated } : {}) }
}

export function game8Codes(game: GameId, sourceUrl: string): Provider<CodeReport> {
  return {
    id: `${game}.codes.game8`,
    game,
    kind: 'codes',
    label: SOURCE_NAME,
    sourceUrl,
    schema: CodeReportSchema,
    fetch: async () => parseGame8Codes(await fetchText(sourceUrl))
  }
}
