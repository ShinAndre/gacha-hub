import { SkillBookSchema } from '../../shared/schemas'
import type { SkillBook, SkillEntry } from '../../shared/skills'
import { fetchText } from '../http'
import type { Provider } from './types'

// Endfield and Chaos Zero Nightmare: the official channel has a video of the moves of each character. YouTube videos
// are played from YouTube, never downloaded.

const LISTS = {
  ef: {
    id: 'PL3ZV9DVJDWH6Laa807Tu70joyD-QHLvuh',
    // "Arknights: Endfield Operator Combat Demo: Laevatain", also with a dash
    title: /Operator Combat Demo\s*[:\-–—|]\s*(.+?)\s*$/i
  },
  czn: {
    id: 'PLrW30tpD-i8aI66Xw5vYUynkwXXgNFBlE',
    // "[Chaos Zero Nightmare] Mei Lin | Combat Motion"
    title: /\]\s*(.+?)\s*\|\s*Combat Motion/i
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

/** Id and title of the videos in the page of a playlist. */
export function playlistVideos(html: string): { id: string; title: string }[] {
  const json = /ytInitialData\s*=\s*(\{.*?\});\s*<\/script>/s.exec(html)?.[1]
  if (!json) throw new Error('YouTube: no list in the page (layout changed?)')
  const found: { id: string; title: string }[] = []
  const walk = (v: unknown): void => {
    if (!isRecord(v)) return
    const item = v.lockupViewModel as
      | {
          contentId?: unknown
          metadata?: { lockupMetadataViewModel?: { title?: { content?: unknown } } }
        }
      | undefined
    const title = item?.metadata?.lockupMetadataViewModel?.title?.content
    if (typeof item?.contentId === 'string' && typeof title === 'string')
      found.push({ id: item.contentId, title })
    else Object.values(v).forEach(walk)
  }
  walk(JSON.parse(json))
  return found
}

export function parseSkillVideos(html: string, game: keyof typeof LISTS): SkillBook {
  const entries: SkillEntry[] = playlistVideos(html).flatMap(({ id, title }) => {
    const name = LISTS[game].title.exec(title)?.[1]
    return name && /^[\w-]{11}$/.test(id)
      ? [{ name, url: `https://www.youtube.com/watch?v=${id}`, skills: [], video: id }]
      : []
  })
  if (!entries.length) throw new Error('YouTube: no combat video in the list (layout changed?)')
  return { source: 'YouTube', entries }
}

export function youtubeSkills(game: keyof typeof LISTS): Provider<SkillBook> {
  const sourceUrl = `https://www.youtube.com/playlist?list=${LISTS[game].id}`
  return {
    id: `${game}.skills.youtube`,
    game,
    kind: 'skills',
    label: 'YouTube (combat videos)',
    sourceUrl,
    schema: SkillBookSchema,
    fetch: async () => parseSkillVideos(await fetchText(sourceUrl), game)
  }
}
