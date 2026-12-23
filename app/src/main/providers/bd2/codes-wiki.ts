import type { CodeReport } from '../../../shared/codes'
import { CodeReportSchema } from '../../../shared/schemas'
import { fetchText } from '../../http'
import { clean, endOfDay, isCode, requireCodes, saysNoCodes } from '../codes-shared'
import { loadPage } from '../load-page'
import { readPageDate, requireWholePage } from '../page-date'
import type { Provider } from '../types'

const SOURCE_URL = 'https://browndust2.wiki/codes'
const SOURCE_NAME = 'browndust2.wiki'

/** End of a window: "30 Nov 2026 15:00 UTC – 31 Dec 2026 14:59 UTC", "Until ~31 Jan 2027". */
function readEnd(window: string): string | undefined {
  const last = [...window.matchAll(/(\d{1,2} [A-Za-z]+ \d{4})(?: (\d{2}:\d{2}) UTC)?/g)].at(-1)
  const end = last && endOfDay(last[1])
  return end && last[2] ? `${end.slice(0, 10)}T${last[2]}:59.000Z` : end
}

/** Table "Code | Window | Notes" under "Active codes"; the expired ones are the capitals of the list under "Expired codes". */
export function parseBd2WikiCodes(html: string): CodeReport {
  requireWholePage(SOURCE_NAME, html)
  const $ = loadPage(html)
  const part = (title: RegExp): ReturnType<typeof $> =>
    $('h2')
      .filter((_, h) => title.test(clean($(h).text())))
      .first()
      .nextUntil('h2')
  const section = part(/^Active codes/i)
  const active = section
    .find('tr')
    .toArray()
    .flatMap((row) => {
      const [code, window, notes] = $(row)
        .children('td')
        .toArray()
        .map((c) => clean($(c).text()))
      if (!code || !isCode(code)) return []
      const expires = readEnd(window ?? '')
      return [{ code, rewards: notes ?? '', ...(expires ? { expires } : {}) }]
    })
  requireCodes(SOURCE_NAME, active, saysNoCodes(clean(section.text())))
  // "2026BD2SEP, 2026BD2AUG, ..." or "BD2UNZIPPED — livestream gift": codes are the words before any other text
  const expired = part(/^Expired codes/i)
    .find('li')
    .toArray()
    .flatMap((li) => clean($(li).text()).split(/ [—(]/)[0].split(', '))
    .filter((c) => isCode(c) && c === c.toUpperCase())
  const sourceUpdated = readPageDate(html)
  return { source: SOURCE_NAME, active, expired, ...(sourceUpdated ? { sourceUpdated } : {}) }
}

export const bd2CodesWiki: Provider<CodeReport> = {
  id: 'bd2.codes.wiki',
  game: 'bd2',
  kind: 'codes',
  label: SOURCE_NAME,
  sourceUrl: SOURCE_URL,
  schema: CodeReportSchema,
  fetch: async () => parseBd2WikiCodes(await fetchText(SOURCE_URL))
}
