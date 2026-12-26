import { GACHAGG, type CatalogueGame } from '../../../shared/added-games'
import type { AddedGameId } from '../../../shared/types'
import { loadPage } from '../load-page'
import { requireWholePage } from '../page-date'
import { clean } from '../tier-label'
import { getPage } from './pages'

/** Games the app already has, better. */
export const OWN = new Set([
  'honkai-star-rail',
  'zenless-zone-zero',
  'arknights',
  'arknights-endfield',
  'limbus-company',
  'silver-palace',
  'chaos-zero-nightmare',
  'wuthering-waves',
  'outerplane',
  'fate-grand-order'
])
/** Far below what the site has (over a hundred): the page changed. */
const MIN_GAMES = 20

/** Games of gacha.gg by name: the links of its first page that have the icon of a game. */
export function parseCatalogue(html: string): CatalogueGame[] {
  requireWholePage('gacha.gg', html)
  const $ = loadPage(html)
  const games = new Map<string, CatalogueGame>()
  $('a[href^="/"]').each((_, a) => {
    const slug = /^\/([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec($(a).attr('href') ?? '')?.[1]
    if (!slug || OWN.has(slug) || games.has(slug)) return
    const icon = $(a)
      .find('img')
      .toArray()
      .map((img) => decodeURIComponent($(img).attr('src') ?? ''))
      .map((src) => /\/img\/games\/[\w.-]+-icon\.(?:webp|png)/.exec(src)?.[0])
      .find(Boolean)
    // a badge may follow the name: "Upcoming"
    const spans = $(a)
      .find('span')
      .toArray()
      .map((s) => clean($(s).text()))
    const name = spans.find(Boolean) ?? clean($(a).text())
    if (icon && name)
      games.set(slug, { id: `x-${slug}` as AddedGameId, name, icon: `${GACHAGG}${icon}` })
  })
  if (games.size < MIN_GAMES)
    throw new Error(`gacha.gg: ${games.size} games in the catalogue (layout changed?)`)
  return [...games.values()].sort((a, b) => a.name.localeCompare(b.name, 'en'))
}

export const getCatalogue = async (): Promise<CatalogueGame[]> =>
  parseCatalogue(await getPage(`${GACHAGG}/`))
