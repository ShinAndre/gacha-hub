import { BUILD_SOURCES, KNOWN_SOURCES } from '../../../shared/sources'
import { BuildIndexSchema } from '../../../shared/schemas'
import type { GameId } from '../../../shared/types'
import { fetchText } from '../../http'
import { loadPage } from '../load-page'
import { requireWholePage } from '../page-date'
import type { Provider } from '../types'
import { parseDotggIndex } from './dotgg'
import { parseRhodesIndex } from './rhodes'
import { clean } from './shared'

type Index = Record<string, string>
const RHODES_SITEMAP = 'https://arknightsguide.com/sitemap.xml'

const pageUrl = (href: string | undefined): string | undefined =>
  href && /\/archives\/\d+$/.test(href) ? new URL(href, 'https://game8.co').href : undefined

/** Links whose text is the name of a character and a fixed ending ("Gilberta Build"). */
export function parseLinkIndex(html: string, text: RegExp): Index {
  const $ = loadPage(html)
  const out: Index = {}
  $('a').each((_, a) => {
    const name = text.exec(clean($(a).text()))?.[1]
    const url = pageUrl($(a).attr('href'))
    if (name && url && !/^All\b/.test(name)) out[name] ??= url
  })
  return out
}

/** Menu of the Zenless Zone Zero pages: the lists of released and upcoming characters. */
export function parseZzzIndex(html: string): Index {
  const $ = loadPage(html)
  const out: Index = {}
  $('.menuItem-header--4')
    .filter((_, h) => /^(?:Released|Upcoming) Characters$/i.test(clean($(h).text())))
    .next('ul')
    .find('a')
    .each((_, a) => {
      const name = clean($(a).text())
      const url = pageUrl($(a).attr('href'))
      if (name && url && !/^All\b/.test(name)) out[name] ??= url
    })
  return out
}

/** Table "Character | Best Build" of Silver Palace. */
export function parseSpIndex(html: string): Index {
  const $ = loadPage(html)
  const out: Index = {}
  $('table').each((_, table) => {
    if (!/^Character ?Best Build$/i.test(clean($(table).find('tr').first().text()))) return
    $(table)
      .find('tr')
      .each((__, row) => {
        const a = $(row).children('td').first().find('a').first()
        const name = clean(a.text()) || clean(a.find('img').attr('alt') ?? '')
        const url = pageUrl(a.attr('href'))
        if (name && url) out[name] ??= url
      })
  })
  return out
}

/** `min`: about 75% of the pages of December 2026; with fewer the saved index is kept. */
function indexProvider(
  game: GameId,
  min: number,
  parse: (page: string) => Index,
  address = BUILD_SOURCES[game].url
): Provider<Index> {
  const { index: id, label, url } = BUILD_SOURCES[game]
  return {
    id,
    game,
    kind: 'build',
    label: KNOWN_SOURCES[game]?.find((s) => s.id === id)?.label ?? label,
    sourceUrl: url,
    schema: BuildIndexSchema,
    fetch: async () => {
      const page = await fetchText(address)
      if (address.endsWith('.xml')) {
        if (!page.includes('</urlset>')) throw new Error(`${label}: the page has no end (cut off?)`)
      } else requireWholePage(label, page)
      const index = parse(page)
      const n = Object.keys(index).length
      if (n < min)
        throw new Error(
          `${label}: ${n} build pages in the index, expected at least ${min} (layout changed?)`
        )
      return index
    }
  }
}

export const zzzBuildIndex = indexProvider('zzz', 48, parseZzzIndex)
export const akBuildIndex = indexProvider('ak', 310, parseRhodesIndex, RHODES_SITEMAP)
export const efBuildIndex = indexProvider('ef', 27, (html) =>
  parseLinkIndex(html, /^(.+?) (?:Best )?Builds?(?: and Teams)?$/)
)
export const bd2BuildIndex = indexProvider('bd2', 40, parseDotggIndex)
export const spBuildIndex = indexProvider('sp', 14, parseSpIndex)
export const cznBuildIndex = indexProvider('czn', 30, (html) =>
  parseLinkIndex(html, /^(.+?) Best (?:Team|Build)(?: and Build)?$/)
)
