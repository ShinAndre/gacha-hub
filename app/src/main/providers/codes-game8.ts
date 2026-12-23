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

/** End of a code: "Expires 12/31/2027", or "Duration: December 19 - December 31" without a year. */
function readEnd(text: string, pageDate: string | undefined): string | undefined {
  const day = /Expires:? (\d{1,2}\/\d{1,2}\/\d{4})/i.exec(text)?.[1]
  if (day) return endOfDay(day)
  const end = /Duration:? .*[-–] ?([A-Za-z]+ \d{1,2})(?:, (\d{4}))?/i.exec(text)
  if (!end) return undefined
  if (end[2]) return endOfDay(`${end[1]}, ${end[2]}`)
  return pageDate && endOfDayNear(end[1], pageDate)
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
  $('table').each((_, table) => {
    const rows = $(table).find('tr')
    if (!/^(?:Redeem )?Codes?$/i.test(clean(rows.first().children('th').first().text()))) return
    const past = /expired/i.test($(table).prevAll('h2, h3, h4').first().text())
    if (!past) tables++
    rows.slice(1).each((__, row) => {
      const cells = $(row).children('td')
      const cell = cells.first().clone()
      const field = cell.find('input').first().attr('value')
      cell.find('.a-clipboard__container, a').remove()
      const text = clean(cell.text())
      const code = clean(field ?? text.split(' ')[0])
      if (!isCode(code)) return
      if (past) {
        expired.push(code)
        return
      }
      // what is left beside the code: "(Asia Server)", "Only for PC Users"
      const note = text.replace(/(?:Expires|Duration)\b.*$/i, '').replace(/^\((.*)\)$/, '$1')
      const rewards = lines(cells.eq(1)).join(', ')
      const expires = readEnd(text, sourceUpdated)
      active.push({
        code,
        rewards: note.trim() ? `${rewards} (${clean(note).replace(/[()]/g, '')})` : rewards,
        ...(expires ? { expires } : {})
      })
    })
  })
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
