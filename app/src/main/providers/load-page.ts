import * as cheerio from 'cheerio'
// Comes with cheerio, which reads pages with it.
import { adapter } from 'parse5-htmlparser2-tree-adapter'

/**
 * Limits for downloaded pages. cheerio's tools take quadratic time, or run out of stack, on hostile pages
 * (domutils advisories GHSA-42h4-gpjh-8xhf, GHSA-qx47-vpjg-465w and others), and a fixed version does not work with
 * cheerio 1.2. In December 2026 the largest page of our sources had 20 levels and 5600 elements.
 */
export const MAX_DEPTH = 200
export const MAX_ELEMENTS = 30_000

/**
 * `cheerio.load` for downloaded text: the only one the sources may use. It stops while the page is being read, as
 * soon as it passes a limit.
 */
export function loadPage(html: string, options: { sourceCodeLocationInfo?: boolean } = {}): cheerio.CheerioAPI {
  let elements = 0
  const treeAdapter: typeof adapter = {
    ...adapter,
    createElement(...args) {
      if (++elements > MAX_ELEMENTS) throw new Error(`the page has more than ${MAX_ELEMENTS} elements`)
      return adapter.createElement(...args)
    },
    onItemPush(item) {
      let depth = 0
      for (let node = item.parent; node; node = node.parent)
        if (++depth > MAX_DEPTH) throw new Error(`the page has more than ${MAX_DEPTH} nested elements`)
    }
  }
  return cheerio.load(html, { ...options, treeAdapter })
}
