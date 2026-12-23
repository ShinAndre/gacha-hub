import type * as cheerio from 'cheerio'
import type { Element } from 'domhandler'
import { parseSourceDate } from '../../shared/freshness'
import { loadPage } from './load-page'

type Json = Record<string, unknown>
const isRecord = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)
const text = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined)

/** Top-level objects of a JSON-LD script; what is nested in them (comments, lists) describes other things. */
function ldNodes(source: string): Json[] {
  try {
    const root = JSON.parse(source) as unknown
    const list = Array.isArray(root)
      ? root
      : isRecord(root) && Array.isArray(root['@graph'])
        ? root['@graph']
        : [root]
    return list.filter(isRecord)
  } catch {
    return []
  }
}

/** Address without anchor and final slash: both lead to the same page. */
function pageOf(address: string, base?: string): string {
  try {
    const u = new URL(address, base)
    return `${u.origin}${u.pathname.replace(/\/+$/, '')}${u.search}`
  } catch {
    return address
  }
}

/** Parts of the page that are not the article: comments, related articles, menus. */
export function outsideArticle($: cheerio.CheerioAPI): cheerio.Cheerio<Element> {
  const title = $('h1').first()
  return (
    $<Element, string>(
      'aside, nav, footer, [id*="comment" i], [class*="comment" i], [class*="related" i]'
    )
      // some sites put such a class on the whole page
      .filter((_, e) => $(e).find(title).length === 0 && !$(e).is('body'))
  )
}

/** Address of the page a JSON-LD article is about, when it says so. */
function ldAddress(node: Json): string | undefined {
  const page = node.mainEntityOfPage
  return text(node.url) ?? (isRecord(page) ? (text(page.url) ?? text(page['@id'])) : text(page))
}

/**
 * Date the article itself declares for its last update, as ISO UTC, or undefined: its JSON-LD `dateModified`,
 * its meta tag or `itemprop`, then the label under its title ("Last updated on: …", "Updated: …", "Updated on …").
 * Without any of these, its JSON-LD `datePublished`.
 * Dates in comments, related articles or the body text do not count.
 */
export function readPageDate(html: string): string | undefined {
  const $ = loadPage(html)
  const canonical = $('link[rel="canonical"]').attr('href')
  const nodes = $('script[type="application/ld+json"]')
    .toArray()
    .flatMap((s) => ldNodes($(s).text()))
    .filter((n) => {
      const address = ldAddress(n)
      return !canonical || !address || pageOf(address, canonical) === pageOf(canonical)
    })
  const ldDate = (field: 'dateModified' | 'datePublished'): string | undefined => {
    for (const type of [/(Article|Posting)$/, /Page$/]) {
      for (const n of nodes) {
        const date =
          [n['@type']].flat().some((t) => type.test(String(t))) && parseSourceDate(text(n[field]))
        if (date) return date
      }
    }
    return undefined
  }
  const modified = ldDate('dateModified')
  if (modified) return modified
  outsideArticle($).remove()
  const declared =
    parseSourceDate($('meta[property="article:modified_time"]').attr('content')) ??
    parseSourceDate($('time[itemprop="dateModified"]').first().attr('datetime'))
  if (declared) return declared
  return labelDate($.html()) ?? ldDate('datePublished')
}

/** Date of the label between the title and the first section. */
function labelDate(page: string): string | undefined {
  const start = page.search(/<h1[\s>]/i)
  if (start < 0) return undefined
  const head = loadPage(page.slice(start).split(/<h2[\s>]/i)[0]).text()
  const label = /Updated(?:\s+on\s*:?|\s*:)\s*([A-Za-z]+\.? \d{1,2}(?:st|nd|rd|th)?,? \d{4})/i
  return parseSourceDate(label.exec(head)?.[1])
}

/**
 * Throws when the page has no end tag: it was cut off on the way. Lists on it can be short without any other sign.
 * Scripts may follow the tag, so it need not be the last text.
 */
export function requireWholePage(source: string, html: string): void {
  if (!/<\/html\s*>/i.test(html)) throw new Error(`${source}: the page has no end (cut off?)`)
}

/** Throws when a tier list has too few entries, so that the old cache is kept. */
export function requireEntries(source: string, count: number, min: number): void {
  if (count < min)
    throw new Error(
      `${source}: ${count} entries in the tier list, expected at least ${min} (layout changed?)`
    )
}
