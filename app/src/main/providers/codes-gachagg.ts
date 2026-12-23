import type * as cheerio from 'cheerio'
import type { Element } from 'domhandler'
import type { CodeReport } from '../../shared/codes'
import { CodeReportSchema } from '../../shared/schemas'
import type { GameId } from '../../shared/types'
import { fetchText } from '../http'
import { clean, endOfDay, isCode, requireCodes, saysNoCodes } from './codes-shared'
import { loadPage } from './load-page'
import { requireWholePage } from './page-date'
import type { Provider } from './types'

const SOURCE_NAME = 'gacha.gg'

/**
 * gacha.gg code page -> CodeReport: the lists under "Working codes" and "Expired codes". What it calls "Reported, not
 * confirmed yet" is left out: in December 2026 it had codes of Endfield on the page of Arknights.
 */
export function parseGachaggCodes(html: string): CodeReport {
  requireWholePage(SOURCE_NAME, html)
  const $ = loadPage(html)
  /** What stands between a heading and the next one; the headings are wrapped in a box of their own. */
  const section = (title: RegExp): cheerio.Cheerio<Element> => {
    const head = $('h2')
      .filter((_, h) => title.test(clean($(h).text())))
      .first()
      .parent()
    return head.nextUntil(':is(h2, h3, h4), :has(> :is(h2, h3, h4))')
  }
  const read = (part: cheerio.Cheerio<Element>): { code: string; rewards: string }[] =>
    part
      .find('li')
      .addBack('li')
      .toArray()
      .flatMap((li) => {
        // a working code stands in a box with a "Copy" button, an expired one directly in the list
        const copy = $(li).find('button[aria-label^="Copy "]')
        const [codeBox, rewardBox] = (copy.length ? copy.parent() : $(li))
          .children('span')
          .toArray()
        const code = clean(copy.attr('aria-label')?.slice(5) ?? $(codeBox).text())
        if (!isCode(code)) return []
        const rewards = $(rewardBox)
          .find('> span > span')
          .toArray()
          .map((e) => clean($(e).text()))
          .filter(Boolean)
          .join(', ')
        return [{ code, rewards }]
      })
  const working = section(/^Working codes$/i)
  const active = read(working)
  requireCodes(SOURCE_NAME, active, saysNoCodes(clean(working.text())))
  const checked = /Last checked (\d{1,2} [A-Za-z]+ \d{4})/i.exec(clean($('body').text()))?.[1]
  const sourceUpdated = checked && endOfDay(checked)?.slice(0, 10)
  return {
    source: SOURCE_NAME,
    active,
    expired: read(section(/^Expired codes$/i)).map((c) => c.code),
    ...(sourceUpdated ? { sourceUpdated } : {})
  }
}

export function gachaggCodes(game: GameId, slug: string): Provider<CodeReport> {
  const sourceUrl = `https://www.gacha.gg/${slug}/codes`
  return {
    id: `${game}.codes.gachagg`,
    game,
    kind: 'codes',
    label: SOURCE_NAME,
    sourceUrl,
    schema: CodeReportSchema,
    fetch: async () => parseGachaggCodes(await fetchText(sourceUrl))
  }
}
