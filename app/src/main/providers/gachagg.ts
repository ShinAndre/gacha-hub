import type { Character, GameId } from '../../shared/types'
import { fetchText } from '../http'
import { requireRoster } from './roster'
import { loadPage } from './load-page'

const SITE = 'https://www.gacha.gg'
const SOURCE = 'gacha.gg'
/** Far more than any roster needs; the longest one has two. */
const MAX_PAGES = 10
const MAX_SKIPPED = 2

export interface RosterEntry {
  slug: string
  name: string
  icon: string
  art: string
  /** 0 when the page does not state it */
  rarity: number
  element?: string
  role?: string
  /** known from a tier list alone: it has no page */
  ranked?: true
}

interface RosterPage {
  chars: unknown[]
  total: number
  pages: number
}

type Json = Record<string, unknown>
const isRecord = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)
/** Text of a field; "$undefined" is how the data of the page writes a missing value. */
const str = (v: unknown): string | undefined =>
  typeof v === 'string' && v.trim() && v.trim() !== '$undefined' ? v.trim() : undefined

export const gachaggUrl = (slug: string): string => `${SITE}/${slug}/characters`

/** First object with a `chars` list, at any depth. */
function findChars(v: unknown): Json | undefined {
  if (isRecord(v) && Array.isArray(v.chars)) return v
  const parts = Array.isArray(v) ? v : isRecord(v) ? Object.values(v) : []
  for (const part of parts) {
    const found = findChars(part)
    if (found) return found
  }
  return undefined
}

/** The data in the scripts of a page made with Next.js: pieces of a text with one `id:JSON` per line. */
export function pageData(html: string): string {
  const $ = loadPage(html)
  let text = ''
  for (const script of $('script').toArray()) {
    const args = /^self\.__next_f\.push\((\[[\s\S]*\])\)$/.exec($(script).text().trim())?.[1]
    if (!args) continue
    try {
      const piece = (JSON.parse(args) as unknown[])[1]
      if (typeof piece === 'string') text += piece
    } catch {
      // another kind of script
    }
  }
  return text
}

/**
 * The roster a page carries as data. The cards
 * of the page show only part of it (no role, rarity as a colour).
 */
function readPage(html: string): RosterPage {
  const text = pageData(html)
  for (const line of text.split('\n')) {
    if (!line.includes('"chars":')) continue
    try {
      const data = findChars(JSON.parse(line.slice(line.indexOf(':') + 1)))
      if (data && typeof data.total === 'number' && typeof data.pages === 'number')
        return { chars: data.chars as unknown[], total: data.total, pages: data.pages }
    } catch {
      // not a line of data
    }
  }
  throw new Error(`${SOURCE}: no characters in the page (layout changed?)`)
}

/** Address of a picture as the page gives it; only those of the site itself. */
function picture(path: unknown): string | undefined {
  const p = str(path)
  return p?.startsWith('/img/') ? `${SITE}${p}` : undefined
}

function toEntry(raw: unknown): RosterEntry | null {
  if (!isRecord(raw)) return null
  // the site writes some names in quotes ("Cinderella"), the tier lists do not
  const [slug, name] = [str(raw.slug), str(str(raw.name)?.replace(/["“”]/g, ''))]
  const [face, card] = [picture(raw.imageUrl), picture(raw.card)]
  const [icon, art] = [face ?? card, card ?? face]
  if (!slug || !name || !icon || !art) return null
  const [element, role] = [str(raw.element), str(raw.role)]
  return {
    slug,
    name,
    icon,
    art,
    rarity: Number(/^([1-6])-star$/.exec(str(raw.rarityLabel) ?? '')?.[1] ?? 0),
    ...(element ? { element } : {}),
    ...(role ? { role } : {})
  }
}

/** Throws when more than two characters of the page cannot be used: no slip, but a renamed field. */
export function requireFewSkipped(skipped: number, what: string, max = MAX_SKIPPED): void {
  if (skipped > max)
    throw new Error(`${SOURCE}: ${skipped} characters without ${what} (format changed?)`)
  if (skipped > 0) console.warn(`${SOURCE}: ${skipped} characters without ${what} skipped`)
}

/**
 * A character without one of its two pictures shows the other in both places. Throws when most of them lack the same
 * one, as requireRoster does for the other fields: it was renamed, and every character would get the wrong picture.
 */
function requireOwnPictures(raw: unknown[]): void {
  for (const field of ['imageUrl', 'card'] as const) {
    const missing = raw.filter((r) => isRecord(r) && !picture(r[field])).length
    if (missing * 2 > raw.length)
      throw new Error(
        `${SOURCE}: ${missing} of ${raw.length} characters without ${field} (format changed?)`
      )
    if (missing > 0)
      console.warn(
        `${SOURCE}: ${missing} characters without ${field}, shown with their other picture`
      )
  }
}

/** A name the site has nothing about yet: it says itself that there is no picture. A renamed field would be missing. */
const isStub = (raw: unknown): boolean =>
  isRecord(raw) && raw.imageUrl === null && raw.card === null

/**
 * Characters of all the pages of a roster. Throws unless they are as many as the pages announce, each once. `lenient`: for
 * a game nobody has checked: the empty entries are left out, a tenth of the others may not be readable, and most of
 * them may have only one picture.
 */
export function parseRosterPages(html: string[], lenient = false): RosterEntry[] {
  const pages = html.map(readPage)
  const all = pages.flatMap((p) => p.chars)
  for (const { total } of pages)
    if (all.length !== total)
      throw new Error(`${SOURCE}: ${all.length} of ${total} characters (incomplete roster)`)
  const raw = lenient ? all.filter((r) => !isStub(r)) : all
  const entries = raw.map(toEntry).filter((e) => e !== null)
  requireFewSkipped(
    raw.length - entries.length,
    'name or picture',
    lenient ? Math.max(MAX_SKIPPED, raw.length * 0.1) : MAX_SKIPPED
  )
  if (!lenient) requireOwnPictures(raw)
  if (new Set(entries.map((e) => e.slug)).size !== entries.length)
    throw new Error(`${SOURCE}: the same character twice (incomplete roster)`)
  return entries
}

/** The roster page of a game and those that follow it. */
export async function fetchRosterPages(
  slug: string,
  getText = fetchText,
  most = MAX_PAGES
): Promise<string[]> {
  const html = [await getText(gachaggUrl(slug))]
  const { pages } = readPage(html[0])
  if (pages > most) throw new Error(`${SOURCE}: ${pages} roster pages (layout changed?)`)
  for (let n = 2; n <= pages; n++) html.push(await getText(`${gachaggUrl(slug)}/page/${n}`))
  return html
}

/** The site has a bigger picture of every character, which the roster does not name. */
const WHOLE_FIGURE: Partial<Record<GameId, string>> = { czn: 'splash', sp: 'full' }

/** Address of the whole figure, built from that of the card; a second version of a card ("-v2") has the same figure. */
function wholeFigure(game: GameId, art: string): string {
  if (game === 'lc') return art.replace('/id/thumb/', '/id/info/')
  const kind = WHOLE_FIGURE[game]
  return kind ? art.replace(/(-v\d+)?-(card|tile|face)\.webp$/, `-${kind}.webp`) : art
}

/** What the page gives of a character, apart from its id. */
export function characterFields(game: GameId, e: RosterEntry): Omit<Character, 'id'> {
  return {
    game,
    name: e.name,
    rarity: e.rarity,
    ...(e.element ? { element: e.element } : {}),
    ...(e.role ? { path: e.role } : {}),
    icon: e.icon,
    art: e.art,
    portrait: wholeFigure(game, e.art)
  }
}

/** Roster of a game with one page entry per character. Throws below `min`, see also requireRoster. */
export function parseGachaggCharacters(html: string[], game: GameId, min: number): Character[] {
  const characters = parseRosterPages(html).map((e) => ({
    id: e.slug,
    ...characterFields(game, e)
  }))
  return requireRoster(SOURCE, characters, min)
}
