import { normalizeName } from '../../../shared/names'
import { fetchText } from '../../http'
import { loadPage } from '../load-page'

// The official site gives its news as files. For every resonator there is a "Profile Reveal": a poster of the whole
// figure, one with the face, and an animation of each skill.

const NEWS = 'https://hw-media-cdn-mingchao.kurogame.com/akiwebsite/website2.0/json/G152/en'
export const NEWS_LIST = `${NEWS}/MainMenu.json`
/** Page of an article for people. */
export const newsPage = (id: number): string =>
  `https://wutheringwaves.kurogames.com/en/main/news/detail/${id}`

export interface Reveal {
  id: number
  name: string
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

/** The profiles in the list of the news, the newest of each resonator. */
export function parseReveals(json: string): Reveal[] {
  const list: unknown = JSON.parse(json)
  const articles = isRecord(list) && Array.isArray(list.article) ? list.article : []
  const found = new Map<string, Reveal>()
  for (const a of articles) {
    if (!isRecord(a) || typeof a.articleId !== 'number' || typeof a.articleTitle !== 'string')
      continue
    // "Profile Reveal | Dream Weaving — Lily", also with a hyphen and without spaces around the dash
    const name = /^Profile Reveal\b.*(?:—|\s-\s)\s*([^—]+?)\s*$/.exec(a.articleTitle)?.[1]
    if (!name) continue
    const key = normalizeName(name)
    const before = found.get(key)
    if (!before || before.id < a.articleId) found.set(key, { id: a.articleId, name })
  }
  if (found.size === 0) throw new Error('Wuthering Waves: no profiles in the news (changed?)')
  return [...found.values()]
}

/** Pictures of an article, in its order. */
export function parseArticle(json: string): string[] {
  const article: unknown = JSON.parse(json)
  if (!isRecord(article) || typeof article.articleContent !== 'string')
    throw new Error('Wuthering Waves: an article without content (changed?)')
  const $ = loadPage(article.articleContent)
  return $('img')
    .toArray()
    .map((i) => $(i).attr('src') ?? '')
    .filter((src) => /^https:\/\/\S+$/.test(src))
}

export const readArticle = async (id: number, getText = fetchText): Promise<string[]> =>
  parseArticle(await getText(`${NEWS}/article/${id}.json`))
