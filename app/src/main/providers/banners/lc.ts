import type { Banner, BannerReport } from '../../../shared/banners'
import { BannerReportSchema } from '../../../shared/schemas'
import { fetchText } from '../../http'
import { clean } from '../codes-shared'
import type { Provider } from '../types'

const SOURCE = 'Project Moon'
const URL = 'https://store.steampowered.com/feeds/news/app/1973530/'
const POST = /^(\d{4})\.(\d{2})\.(\d{2}) \(KST\) (.*New Identity.*)$/
const PICTURE = /https:\/\/clan\.[a-z.]*steamstatic\.com\/images\/[\w/]+\.(?:png|jpe?g)/g

/** What a tag of the feed holds. The feed is short and flat, and nothing of its markup is ever shown. */
const inside = (part: string, tag: string): string =>
  new RegExp(`<${tag}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${tag}>`)
    .exec(part)?.[1]
    .trim() ?? ''

const dayBefore = (day: string): string =>
  new Date(Date.parse(day) - 86_400_000).toISOString().slice(0, 10)

/**
 * The official news of Limbus Company. The post of a Target Extraction gives the day in its title; the names and the
 * skills are written in its pictures only, so the pictures are shown.
 */
export function parseLimbusNews(xml: string): BannerReport {
  const items = xml.split('<item>').slice(1)
  if (items.length === 0) throw new Error(`${SOURCE}: no news in the feed (changed?)`)
  const days = new Map<string, { pictures: string[]; link?: string }>()
  for (const item of items) {
    const post = POST.exec(clean(inside(item, 'title')))
    if (!post) continue
    const day = `${post[1]}-${post[2]}-${post[3]}`
    const known = days.get(day) ?? { pictures: [] }
    const pictures = inside(item, 'description').match(PICTURE) ?? []
    days.set(day, {
      pictures: [...new Set([...known.pictures, ...pictures])],
      // the post with the pictures says more than the one with the video
      link: pictures.length > 0 || !known.link ? inside(item, 'link') : known.link
    })
  }
  const inOrder = [...days].sort(([a], [b]) => (a < b ? 1 : -1))
  return {
    source: SOURCE,
    official: true,
    past: [],
    announced: [],
    banners: inOrder.map(([start, { pictures, link }], i): Banner => ({
      people: [],
      title: 'New Identities and E.G.O, Target Extraction',
      start,
      // a new one takes the place of the last
      ...(i > 0 ? { end: dayBefore(inOrder[i - 1][0]) } : {}),
      ...(pictures.length > 0 ? { pictures } : {}),
      ...(link?.startsWith('https://') ? { link } : {})
    }))
  }
}

export const lcBanners: Provider<BannerReport> = {
  id: 'lc.banners.steam',
  game: 'lc',
  kind: 'banners',
  label: 'Project Moon (Steam news)',
  sourceUrl: URL,
  schema: BannerReportSchema,
  fetch: async () => parseLimbusNews(await fetchText(URL))
}
