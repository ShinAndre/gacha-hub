import { z } from 'zod'
import type { Announced, BannerReport } from '../../../shared/banners'
import { BannerReportSchema } from '../../../shared/schemas'
import { fetchJson } from '../../http'
import { clean } from '../codes-shared'
import type { Provider } from '../types'

const SOURCE = 'HoYoLAB'
const LIST = 'https://bbs-api-os.hoyolab.com/community/post/wapi/getNewsList'
const PAGE = 50
/** About three months of posts: characters are shown one version before their own. */
const PAGES = 3

const PostsSchema = z.object({
  retcode: z.literal(0),
  data: z.object({
    list: z.array(
      z.object({
        post: z.object({
          post_id: z.string(),
          subject: z.string(),
          content: z.string(),
          created_at: z.number()
        }),
        cover_list: z.array(z.object({ url: z.string() })).nullish(),
        image_list: z.array(z.object({ url: z.string() })).nullish()
      })
    )
  })
})
export type Posts = z.infer<typeof PostsSchema>

/** Titles of the posts that present a new character, with its name. */
const PRESENTS = {
  // the name of the series changes with the world: "Innominate Cosmic Fantasy" | Hearthlorn
  hsr: /^["“][^"”]+["”] \| (.{2,40})$/,
  zzz: /^(?:\(.{1,20}\) )?Agent Record \| (.{2,40})$/
}
export type HoyoGame = keyof typeof PRESENTS
const NUMBER: Record<HoyoGame, number> = { hsr: 6, zzz: 8 }

/** The new characters in the official posts of a game, each once: the post with a picture and words is the best one. */
export function parseAnnounced(game: HoyoGame, posts: Posts['data']['list']): Announced[] {
  const found = new Map<string, Announced>()
  for (const { post, cover_list, image_list } of posts) {
    const name = PRESENTS[game].exec(clean(post.subject))?.[1]
    if (!name) continue
    // a frame of a video is not served as a picture; another post of the same character has a real one
    const picture = [...(cover_list ?? []), ...(image_list ?? [])].find(
      (p) => !p.url.includes('//vod-static.')
    )?.url
    const words = clean(post.content)
    const one: Announced = {
      name,
      on: new Date(post.created_at * 1000).toISOString().slice(0, 10),
      link: `https://www.hoyolab.com/article/${post.post_id}`,
      ...(picture ? { picture } : {}),
      ...(words ? { words: words.length > 400 ? `${words.slice(0, 400).trimEnd()}…` : words } : {})
    }
    const known = found.get(name)
    const best = known && (known.words || !one.words) ? known : one
    const any = best.picture ?? known?.picture ?? picture
    found.set(name, any ? { ...best, picture: any } : best)
  }
  return [...found.values()]
}

export function hoyolabBanners(game: HoyoGame): Provider<BannerReport> {
  return {
    id: `${game}.banners.hoyolab`,
    game,
    kind: 'banners',
    label: SOURCE,
    sourceUrl: 'https://www.hoyolab.com',
    schema: BannerReportSchema,
    fetch: async () => {
      const posts: Posts['data']['list'] = []
      for (let n = 0; n < PAGES; n++) {
        const url = `${LIST}?gids=${NUMBER[game]}&page_size=${PAGE}&type=3${n ? `&last_id=${n * PAGE}` : ''}`
        const headers = { 'x-rpc-language': 'en-us' }
        const { list } = PostsSchema.parse(await fetchJson(url, { headers })).data
        posts.push(...list)
        if (list.length < PAGE) break
      }
      if (posts.length === 0) throw new Error(`${SOURCE}: no posts (changed?)`)
      return {
        source: SOURCE,
        official: true,
        banners: [],
        past: [],
        announced: parseAnnounced(game, posts)
      }
    }
  }
}
