import type { CodeReport } from '../../shared/codes'
import { CodeReportSchema } from '../../shared/schemas'
import type { GameId } from '../../shared/types'
import { fetchText } from '../http'
import { clean, isCode, requireCodes, saysNoCodes } from './codes-shared'
import { loadPage } from './load-page'
import { outsideArticle, readPageDate, requireWholePage } from './page-date'
import type { Provider } from './types'

/** "CODE - rewards (new!)" */
function readItem(text: string): { code: string; rewards: string } | null {
  const [, code, rewards = ''] = /^(\S+)(?:\s+[-–—]\s*(.*))?$/.exec(clean(text)) ?? []
  if (!code || !isCode(code)) return null
  return { code, rewards: rewards.replace(/\s*\(new!?\)$/i, '') }
}

/**
 * Article with its codes as list items "CODE - rewards" -> CodeReport. A list belongs to the title above it: a heading,
 * or a short line that ends in a colon ("Expired codes:"). Throws when the active list is missing or empty.
 */
export function parseCodeLists(source: string, html: string): CodeReport {
  requireWholePage(source, html)
  const $ = loadPage(html)
  const sourceUpdated = readPageDate(html)
  outsideArticle($).remove()
  const active: CodeReport['active'] = []
  const expired: string[] = []
  /** the page says it has no active code */
  let none = false
  let part: 'active' | 'expired' | null = null
  $('h2, h3, h4, p, li').each((_, e) => {
    const text = clean($(e).text())
    const heading = $(e).is('h2, h3, h4')
    if ($(e).is('li')) {
      const item = part && readItem(text)
      if (!item) return
      if (part === 'active') active.push(item)
      else expired.push(item.code)
    } else if (heading ? /\bexpired\b/i.test(text) : /^(?:all |the )?expired\b.{0,30}$/i.test(text))
      part = 'expired'
    else if (heading)
      part =
        /\bcodes$/i.test(text) && !/livestream|how|more/i.test(text) && active.length === 0 && !none
          ? 'active'
          : null
    else if (part === 'active' && saysNoCodes(text)) none = true
  })
  requireCodes(source, active, none)
  return { source, active, expired, ...(sourceUpdated ? { sourceUpdated } : {}) }
}

export function listedCodes(
  game: GameId,
  key: string,
  label: string,
  sourceUrl: string
): Provider<CodeReport> {
  return {
    id: `${game}.codes.${key}`,
    game,
    kind: 'codes',
    label,
    sourceUrl,
    schema: CodeReportSchema,
    fetch: async () => parseCodeLists(label, await fetchText(sourceUrl))
  }
}
