import * as cheerio from 'cheerio'
// Comes with cheerio, which reads pages with it.
import { adapter } from 'parse5-htmlparser2-tree-adapter'

/**
 * Limits for downloaded pages. cheerio's tools take quadratic time, or run out of stack, on hostile pages
 * (domutils advisories GHSA-42h4-gpjh-8xhf, GHSA-qx47-vpjg-465w and others), and a fixed version does not work with
 * cheerio 1.2. In December 2026 the largest page of our sources had 20 levels and 11400 elements.
 */
export const MAX_DEPTH = 200
export const MAX_ELEMENTS = 60_000
/** The parser compares every attribute with those before it in the tag. The real pages reach 26, or 99 as counted here. */
export const MAX_ATTRIBUTES = 500

/** Where the parser can be inside a tag, and what each character does there; END leaves the tag. */
const [TAG_NAME, BEFORE_NAME, NAME, AFTER_NAME, BEFORE_VALUE, UNQUOTED, DOUBLE, SINGLE] = [
  0, 1, 2, 3, 4, 5, 6, 7
]
const END = -1
const NEXT = [
  //            space         /             >     =             "         '         other
  /* tag name */ [BEFORE_NAME, BEFORE_NAME, END, TAG_NAME, TAG_NAME, TAG_NAME, TAG_NAME],
  /* before   */ [BEFORE_NAME, BEFORE_NAME, END, NAME, NAME, NAME, NAME],
  /* name     */ [AFTER_NAME, BEFORE_NAME, END, BEFORE_VALUE, NAME, NAME, NAME],
  /* after    */ [AFTER_NAME, BEFORE_NAME, END, BEFORE_VALUE, NAME, NAME, NAME],
  /* = seen   */ [BEFORE_VALUE, UNQUOTED, END, UNQUOTED, DOUBLE, SINGLE, UNQUOTED],
  /* unquoted */ [BEFORE_NAME, UNQUOTED, END, UNQUOTED, UNQUOTED, UNQUOTED, UNQUOTED],
  /* "        */ [DOUBLE, DOUBLE, DOUBLE, DOUBLE, BEFORE_NAME, DOUBLE, DOUBLE],
  /* '        */ [SINGLE, SINGLE, SINGLE, SINGLE, SINGLE, BEFORE_NAME, SINGLE]
]
const kindOf = (code: number): number => {
  const at = ' />="\''.indexOf(String.fromCharCode(code))
  if (at >= 0) return at
  return code === 9 || code === 10 || code === 12 || code === 13 ? 0 : 6
}
const KINDS = Array.from({ length: 128 }, (_, code) => kindOf(code))
const isLetter = (code: number): boolean => (code | 32) >= 97 && (code | 32) <= 122

/**
 * The most attributes one tag of the page can have, or more: whatever looks like the start of a tag counts, also in a
 * script or a comment, and all of them are followed at once, so that none can hide another. One pass, before parsing.
 */
export function mostAttributes(html: string): number {
  let most = 0
  /** For each place inside a tag, the most attributes of the tags that are there now; -1 when there is none. */
  let counts = NEXT.map(() => -1)
  let inside = false
  for (let i = 0; i < html.length; i++) {
    if (!inside) {
      i = html.indexOf('<', i)
      if (i < 0) break
    }
    const code = html.charCodeAt(i)
    if (inside) {
      const kind = KINDS[code] ?? 6
      const next = NEXT.map(() => -1)
      inside = false
      for (let place = 0; place < NEXT.length; place++) {
        const to = counts[place] < 0 ? END : NEXT[place][kind]
        if (to === END) continue
        const count = counts[place] + (to === NAME && place !== NAME ? 1 : 0)
        if (count > next[to]) next[to] = count
        if (count > most) most = count
        inside = true
      }
      counts = next
    }
    if (code === 60 && isLetter(html.charCodeAt(html[i + 1] === '/' ? i + 2 : i + 1))) {
      counts[TAG_NAME] = Math.max(counts[TAG_NAME], 0)
      inside = true
    }
  }
  return most
}

/**
 * `cheerio.load` for downloaded text: the only one the sources may use. It stops before
 * reading the page, or while it is being read, as soon as it passes a limit.
 */
export function loadPage(
  html: string,
  options: { sourceCodeLocationInfo?: boolean } = {}
): cheerio.CheerioAPI {
  if (mostAttributes(html) > MAX_ATTRIBUTES)
    throw new Error(`the page has more than ${MAX_ATTRIBUTES} attributes in one tag`)
  let elements = 0
  const treeAdapter: typeof adapter = {
    ...adapter,
    createElement(...args) {
      if (++elements > MAX_ELEMENTS)
        throw new Error(`the page has more than ${MAX_ELEMENTS} elements`)
      return adapter.createElement(...args)
    },
    onItemPush(item) {
      let depth = 0
      for (let node = item.parent; node; node = node.parent)
        if (++depth > MAX_DEPTH)
          throw new Error(`the page has more than ${MAX_DEPTH} nested elements`)
    }
  }
  return cheerio.load(html, { ...options, treeAdapter })
}
