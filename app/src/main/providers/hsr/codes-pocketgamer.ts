import * as cheerio from 'cheerio'
import { fetchText } from '../../http'
import type { CodeReport } from '../../../shared/codes'
import type { Provider } from '../types'
import { CodeReportSchema } from './codes-hoyo'

const SOURCE_URL = 'https://www.pocketgamer.com/honkai-star-rail/codes/'
const SOURCE_NAME = 'PocketGamer'

/**
 * PocketGamer page -> CodeReport. Active codes: <li><strong>CODE -</strong> rewards</li> under the
 * heading containing "working"; expired codes: same shape under the "Expired" heading.
 * Throws when the active section is missing or empty (layout changed) so the old cache is kept.
 */
export function parsePocketgamerCodes(html: string): CodeReport {
  const $ = cheerio.load(html)
  const section = (re: RegExp): cheerio.Cheerio<any> | null => {
    const h = $('h2, h3').filter((_, e) => re.test($(e).text())).first()
    return h.length ? h : null
  }
  const items = (h: cheerio.Cheerio<any>): { code: string; rewards: string }[] => {
    const out: { code: string; rewards: string }[] = []
    let n = h.next()
    while (n.length && !/^h[1-6]$/i.test(n.prop('tagName') ?? '')) {
      n.find('li').each((_, li) => {
        const strong = $(li).children('strong').first()
        const code = strong.text().replace(/[\s ]+/g, ' ').replace(/\s*[-–—]\s*$/, '').trim()
        if (!/^[A-Za-z0-9]+$/.test(code)) return
        const rewards = $(li).text().replace(strong.text(), '').replace(/[\s ]+/g, ' ').trim()
        out.push({ code, rewards })
      })
      n = n.next()
    }
    return out
  }
  const activeH = section(/working|active/i)
  if (!activeH) throw new Error('PocketGamer: sezione codici attivi non trovata (layout cambiato?)')
  const active = items(activeH)
  if (active.length === 0) throw new Error('PocketGamer: nessun codice attivo trovato (layout cambiato?)')
  const expiredH = section(/expired/i)
  const expired = expiredH ? items(expiredH).map((c) => c.code) : []
  return { source: SOURCE_NAME, active, expired }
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
