import type * as cheerio from 'cheerio'
import type { AnyNode, Element } from 'domhandler'
import type { GuideSection } from '../../../shared/guides'
import { clean } from '../codes-shared'
import { loadPage } from '../load-page'
import { requireWholePage } from '../page-date'

/** An article is condensed: what to do and the numbers. The rest is on its page, one click away. */
const TEXT = 280
const ITEM = 200
const ITEMS = 10
const ROWS = 20
const TABLES = 3

/** What ends an article: lists of links to other pages. */
const END =
  /\b(?:Related (?:Guides|Pages|News)|Navigation|See also|References|Trivia|Gallery|Wiki Contents)$/i

/** Whole sentences up to the limit; the first one always, cut at a word when it is longer. */
export function firstSentences(text: string, max: number): string {
  if (text.length <= max) return text
  let kept = ''
  // the dots of "E.G.O" and of "3.0" end nothing
  for (const s of text.match(/(?:[^.!?]|[.!?]+(?=[^\s.!?"”’)]))+(?:[.!?]+["”’)]*\s*|$)/g) ?? []) {
    if ((kept + s).trimEnd().length > max) break
    kept += s
  }
  if (/[.!?]["”’)]*$/.test(kept.trimEnd())) return kept.trimEnd()
  return `${text.slice(0, max).replace(/\s+\S*$/, '')}…`
}

/**
 * Headings of a page with what is under them, condensed. `root`: the box of the article. Throws when nothing can be read,
 * so that the saved copy is kept.
 */
export function readArticle(source: string, html: string, root: string): GuideSection[] {
  requireWholePage(source, html)
  const $ = loadPage(html)
  const box = $(root).first()
  box
    .find(
      'script, style, noscript, sup, nav, .a-outline, .toc, #toc, .mw-editsection, .navbox, form, [class*="comment" i]'
    )
    .remove()
  // small icons stand for words: "600 [Orundum]", unless the word is written beside them
  box.find('p img[alt], li img[alt], td img[alt], th img[alt]').each((_, img) => {
    const alt = $(img).attr('alt') ?? ''
    const small =
      Number($(img).attr('width') ?? Infinity) <= 48 || $(img).closest('td, th').length > 0
    const holder = $(img).parent().is('p, li, td, th') ? $(img).next() : $(img).parent()
    if (small && /^[\w' -]{2,40}$/.test(alt) && !holder.text().includes(alt))
      $(img).replaceWith(` ${alt} `)
  })
  box.find('br, hr, div, li').after(' ')
  const text = (e: cheerio.Cheerio<AnyNode>): string =>
    clean(e.text())
      .replace(/ +([.,;:!?)])/g, '$1')
      .replace(/^[・•]\s*/, '')
  /** only a link to another page */
  const isLink = (e: Element): boolean => {
    const links = text($(e).find('a'))
    return links !== '' && links.length >= text($(e)).length - 2
  }
  const sections: GuideSection[] = []
  let current: GuideSection | undefined
  let ended = false
  box.find('h2, h3, p, ul, ol, table, dl').each((_, e) => {
    if (ended || $(e).parents('table, li, dl').length > 0) return
    const level = Number(/^h(\d)$/.exec(e.tagName)?.[1] ?? 0)
    if (level) {
      const title = text($(e))
      if (level === 2 && END.test(title)) ended = true
      else sections.push((current = { title, level }))
      return
    }
    if (!current || !text($(e))) return
    if (e.tagName === 'table') {
      const table = readTable($, e, text)
      if (table && (current.tables?.length ?? 0) < TABLES) (current.tables ??= []).push(table)
    } else if (e.tagName === 'p' || e.tagName === 'dl') {
      if (isLink(e) || /table below to jump|jump to (?:a|that) section/i.test(text($(e)))) return
      const room = TEXT - (current.text?.length ?? 0)
      // a second paragraph only when the first one is short
      if (current.text === undefined || room > TEXT / 2)
        current.text = [current.text, firstSentences(text($(e)), room)].filter(Boolean).join(' ')
    } else {
      const items = $(e)
        .children('li')
        .toArray()
        .filter((li) => !isLink(li))
        .map((li) => firstSentences(text($(li)), ITEM))
        .filter(Boolean)
      if (items.length > 0) current.list = [...(current.list ?? []), ...items].slice(0, ITEMS)
    }
  })
  const full = (s: GuideSection): boolean => Boolean(s.text || s.list || s.tables)
  const kept = sections.filter((s, i) => {
    if (full(s)) return true
    // a heading is worth something above its own parts
    const after = sections.slice(i + 1)
    const next = after.findIndex((o) => o.level <= s.level)
    return after.slice(0, next < 0 ? undefined : next).some(full)
  })
  if (!kept.some(full)) throw new Error(`${source}: no text in the article (layout changed?)`)
  return kept
}

/** Null for a table that only leads elsewhere or has a single column. */
function readTable(
  $: cheerio.CheerioAPI,
  table: Element,
  text: (e: cheerio.Cheerio<AnyNode>) => string
): NonNullable<GuideSection['tables']>[number] | null {
  const rows = $(table)
    .find('tr')
    .toArray()
    .map((tr) => $(tr).children('th, td').toArray())
    .filter((cells) => cells.length > 0)
  const linked = text($(table).find('a')).length
  if (linked > 0 && linked >= text($(table)).length * 0.8) return null
  // a menu of the page itself
  if ($(table).find('td a[href^="#"]').length * 2 >= $(table).find('td').length) return null
  const first = rows[0] ?? []
  const hasHead = first.length > 1 && first.every((c) => c.tagName === 'th')
  const read = (cells: Element[]): string[] => cells.map((c) => firstSentences(text($(c)), ITEM))
  const body = (hasHead ? rows.slice(1) : rows)
    .map(read)
    .filter((cells) => cells.length > 1 && cells.filter(Boolean).length > 1)
  if (body.length === 0) return null
  return { head: hasHead ? read(first) : [], rows: body.slice(0, ROWS) }
}
