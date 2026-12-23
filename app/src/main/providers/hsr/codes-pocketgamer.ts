import type * as cheerio from 'cheerio'
import type { AnyNode, Element } from 'domhandler'
import { fetchText } from '../../http'
import { outsideArticle, requireWholePage } from '../page-date'
import type { CodeReport } from '../../../shared/codes'
import type { Provider } from '../types'
import { CodeReportSchema } from '../../../shared/schemas'
import { loadPage } from '../load-page'

const SOURCE_URL = 'https://www.pocketgamer.com/honkai-star-rail/codes/'
const SOURCE_NAME = 'PocketGamer'

/**
 * PocketGamer page -> CodeReport. Active codes: <li><strong>CODE -</strong> rewards</li> under the
 * heading containing "working"; expired codes: same shape under the "Expired" heading.
 * Throws when the active section is missing or empty (layout changed) or the page is cut off, so the old cache is kept.
 */
export function parsePocketgamerCodes(html: string): CodeReport {
  requireWholePage(SOURCE_NAME, html)
  const $ = loadPage(html)
  const section = (re: RegExp): cheerio.Cheerio<Element> | null => {
    const h = $('h2, h3')
      .filter((_, e) => re.test($(e).text()))
      .first()
    return h.length ? h : null
  }
  const items = (h: cheerio.Cheerio<Element>): { code: string; rewards: string }[] => {
    const out: { code: string; rewards: string }[] = []
    let n = h.next()
    while (n.length && !/^h[1-6]$/i.test(n.prop('tagName') ?? '')) {
      n.find('li').each((_, li) => {
        const strong = $(li).children('strong').first()
        const code = strong
          .text()
          .replace(/\s+/g, ' ')
          .replace(/\s*[-–—]\s*$/, '')
          .trim()
        if (!/^[A-Za-z0-9]+$/.test(code)) return
        const rewards = $(li).text().replace(strong.text(), '').replace(/\s+/g, ' ').trim()
        out.push({ code, rewards })
      })
      n = n.next()
    }
    return out
  }
  // Expired codes are a bare text node "A I B I C" between the heading and the next heading.
  const expiredCodes = (h: cheerio.Cheerio<Element>): string[] => {
    const out: string[] = []
    let n: AnyNode | null = h[0].nextSibling
    while (n && !(n.type === 'tag' && /^h[1-6]$/i.test(n.name))) {
      const text = n.type === 'text' ? n.data : $(n).text()
      for (const part of text.split(/\sI\s/)) {
        const t = part.trim()
        if (/^[A-Za-z0-9]+$/.test(t)) out.push(t)
      }
      n = n.nextSibling
    }
    return out
  }
  const activeH = section(/working|active/i)
  if (!activeH) throw new Error('PocketGamer: active codes section not found (layout changed?)')
  const active = items(activeH)
  if (active.length === 0) throw new Error('PocketGamer: no active code found (layout changed?)')
  const expiredH = section(/expired/i)
  const expired = expiredH ? expiredCodes(expiredH) : []
  if (expiredH && expired.length === 0)
    throw new Error('PocketGamer: expired section is empty (layout changed?)')
  const report: CodeReport = { source: SOURCE_NAME, active, expired }
  // The date stands between the title and the first list of codes.
  const flow = $('h1, h2, h3, strong, p').not(outsideArticle($).find('*').addBack()).toArray()
  const title = flow.findIndex((e) => $(e).is('h1'))
  const codes = flow.findIndex((e, i) => i > title && (e === activeH[0] || e === expiredH?.[0]))
  const head = title < 0 || codes < 0 ? [] : flow.slice(title, codes)
  const upd = head
    .map((e) => $(e).text())
    .join('\n')
    .match(/Updated on ([A-Za-z]+) (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})([^\n]*)/i)
  if (upd) {
    const d = new Date(`${upd[1]} ${upd[2]}, ${upd[3]} 00:00:00 UTC`)
    if (!Number.isNaN(d.getTime())) report.sourceUpdated = d.toISOString().slice(0, 10)
    if (/retired/i.test(upd[4])) report.retired = true
  }
  return report
}

export const hsrCodesPocketgamer: Provider<CodeReport> = {
  id: 'hsr.codes.pocketgamer',
  game: 'hsr',
  kind: 'codes',
  label: 'PocketGamer',
  sourceUrl: SOURCE_URL,
  schema: CodeReportSchema,
  async fetch() {
    return parsePocketgamerCodes(await fetchText(SOURCE_URL))
  }
}
