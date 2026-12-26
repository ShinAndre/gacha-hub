import type { CodeReport } from '../../../shared/codes'
import { CodeReportSchema } from '../../../shared/schemas'
import { fetchText } from '../../http'
import { clean, endOfDay, isCode, requireCodes } from '../codes-shared'
import { loadPage } from '../load-page'
import { requireWholePage } from '../page-date'
import type { Provider } from '../types'
import { OUTERPEDIA } from './data'

const SOURCE = 'Outerpedia'
const URL = `${OUTERPEDIA}/coupons`
const DAYS = /^(\d{4}-\d{2}-\d{2}) — (\d{4}-\d{2}-\d{2})$/

/**
 * Its page and not its files, which have the new codes some days later. Each code has its rewards, its first and its last
 * day: they tell whether it works, as the page may have been written before the last day passed.
 */
export function parseOpCodes(html: string, now = Date.now()): CodeReport {
  requireWholePage(SOURCE, html)
  const $ = loadPage(html)
  const all = $('main p')
    .toArray()
    .flatMap((p) => {
      const days = DAYS.exec(clean($(p).text()))
      const box = $(p).parent()
      const code = clean(box.find('button').first().prev('span').text())
      const expires = days && endOfDay(days[2])
      if (!expires || !isCode(code) || Date.parse(days[1]) > now) return []
      const rewards = $(p)
        .prev()
        .children()
        .toArray()
        .map((r) => clean($(r).text()).replace(/ ?x ?([\d,]+)$/, ' ×$1'))
        .filter(Boolean)
      return [{ code, rewards: rewards.join(', '), expires }]
    })
  const active = all.filter((c) => Date.parse(c.expires) >= now)
  requireCodes(SOURCE, all, false)
  return {
    source: SOURCE,
    active,
    expired: all.filter((c) => !active.includes(c)).map((c) => c.code)
  }
}

export const opCodes: Provider<CodeReport> = {
  id: 'op.codes.outerpedia',
  game: 'op',
  kind: 'codes',
  label: SOURCE,
  sourceUrl: URL,
  schema: CodeReportSchema,
  fetch: async () => parseOpCodes(await fetchText(URL))
}
