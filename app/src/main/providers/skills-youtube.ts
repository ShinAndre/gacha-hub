import { SkillBookSchema } from '../../shared/schemas'
import type { SkillBook, SkillEntry } from '../../shared/skills'
import { SKILLS_YOUTUBE } from '../../shared/skills-label'
import type { GameId } from '../../shared/types'
import { fetchText } from '../http'
import type { Provider } from './types'
import chosen from './skill-videos.json'

// The games without a wiki with an animation for each skill: videos of YouTube, played from there and never downloaded.
// skill-videos.json holds those chosen and checked one by one; playlists still going on bring the characters to come.

/** by the id of the character: `[video, author, from, to]`, the best first */
type Chosen = Partial<Record<string, Record<string, [string, string, number?, number?][]>>>

interface Feed {
  id: string
  by: string
  official: boolean
  /** the name of the character in the title of a video */
  title: RegExp
}

const ENDFIELD = 'Arknights: Endfield'
const CZN = 'Chaos Zero Nightmare'
const SILVER_PALACE = 'Silver Palace'
const WUTHERING_WAVES = 'Wuthering Waves'
const FATE_GO = ['【公式】Fate/Grand Order チャンネル', 'Aniplex USA']
/** Official channels, as named in skill-videos.json. */
const OFFICIAL = new Set([ENDFIELD, CZN, SILVER_PALACE, WUTHERING_WAVES, ...FATE_GO])

const FEEDS: Partial<Record<GameId, Feed[]>> = {
  ak: [
    {
      id: 'UULFsU03-l3ZqZVWkxXNYyHa6g',
      by: 'Show_ty しょ同盟',
      official: false,
      // "... スキル使用例（Titi skill Showcase）"
      title: /スキル使用例\s*[（(](.+?) skill Showcase/i
    },
    {
      id: 'UULFZsTgF_B3D9vQ3g9pKxB0wg',
      by: 'Mr. Gotcha',
      official: false,
      // "[Arknights] ... | Titi S1M3 Showcase"
      title: /^\[Arknights[^\]]*\].*\| (.+?)(?: M9)?(?: S1M3.*)? Showcase/i
    }
  ],
  ef: [
    {
      id: 'PL3ZV9DVJDWH6Laa807Tu70joyD-QHLvuh',
      by: ENDFIELD,
      official: true,
      // "Arknights: Endfield Operator Combat Demo: Laevatain", also with a dash
      title: /Operator Combat Demo\s*[:\-–—|]\s*(.+?)\s*$/i
    },
    {
      id: 'PLPH2f477dnayFIKmwd-R42aBQCa58RdiU',
      by: 'ON Game',
      official: false,
      // "Kay Gameplay ~  Kay  Skill & Ultimate Showcase | Arknight Endfield"
      title: /^(.+?)\s+Gameplay\b.*Showcase/i
    }
  ],
  czn: [
    {
      id: 'PLrW30tpD-i8aI66Xw5vYUynkwXXgNFBlE',
      by: CZN,
      official: true,
      // "[Chaos Zero Nightmare] Mei Lin | Combat Motion"
      title: /\]\s*(.+?)\s*\|\s*Combat Motion/i
    }
  ],
  sp: [
    {
      // all the long videos of the channel
      id: 'UULF53zdVfeiX0CSqm-pwol-3A',
      by: SILVER_PALACE,
      official: true,
      // "Silver Palace | Cinderella Character Demo - The Vengeful Ant"
      title: /^Silver Palace \| (.+?) Character Demo\b/i
    }
  ],
  ww: [
    {
      id: 'PLkJ-t-Cn6PgrUDbYKmw0zLIPPqKgV2Bs4',
      by: WUTHERING_WAVES,
      official: true,
      // "Wuthering Waves Resonator Combat Showcase | Suoming"
      title: /Combat Showcase \|\s*(.+?)\s*$/i
    }
  ],
  op: [
    {
      id: 'UULFXZPn7rtldKl9btCj6aBUkw',
      by: 'Pixel Flow',
      official: false,
      // "Valentine (Skills & Voice Lines) - Outerplane"
      title: /^(.+?) \(Skills & Voice Lines\) - Outerplane$/i
    }
  ]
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

const watch = (id: string): string => `https://www.youtube.com/watch?v=${id}`

export function parseSkillVideos(html: string, feed: Omit<Feed, 'id'>): SkillEntry[] {
  const entries: SkillEntry[] = playlistVideos(html).flatMap(({ id, title }) => {
    const name = feed.title.exec(title)?.[1]
    return name && /^[\w-]{11}$/.test(id)
      ? [
          {
            name,
            url: watch(id),
            skills: [],
            videos: [{ id, by: feed.by, official: feed.official }]
          }
        ]
      : []
  })
  if (!entries.length) throw new Error('YouTube: no combat video in the list (layout changed?)')
  return entries
}

export function chosenVideos(game: GameId): SkillEntry[] {
  return Object.entries((chosen as unknown as Chosen)[game] ?? {}).flatMap(([character, videos]) =>
    videos.length
      ? [
          {
            name: character,
            character,
            url: watch(videos[0][0]),
            skills: [],
            videos: videos.map(([id, by, start, end]) => ({
              id,
              by,
              official: OFFICIAL.has(by),
              ...(start ? { start } : {}),
              ...(end ? { end } : {})
            }))
          }
        ]
      : []
  )
}

export function youtubeSkills(game: GameId): Provider<SkillBook> {
  const feeds = FEEDS[game] ?? []
  return {
    id: `${game}.skills.youtube`,
    game,
    kind: 'skills',
    label: SKILLS_YOUTUBE,
    sourceUrl: feeds[0]
      ? `https://www.youtube.com/playlist?list=${feeds[0].id}`
      : 'https://www.youtube.com',
    schema: SkillBookSchema,
    fetch: async (_known, _note, saved) => {
      const lists = await Promise.all(
        feeds.map(async (feed) => {
          try {
            // some titles would come translated, in the language of the country
            const page = await fetchText(`https://www.youtube.com/playlist?list=${feed.id}&hl=en`)
            return parseSkillVideos(page, feed)
          } catch (e) {
            // those of the last time stay, next to the chosen ones, which need no page
            const before = ((await saved?.())?.entries ?? []).filter(
              (entry) => !entry.character && entry.videos?.some((v) => v.by === feed.by)
            )
            if (!before.length && !chosenVideos(game).length) throw e
            console.error(`${game}.skills.youtube: playlist not read`, e)
            return before
          }
        })
      )
      const of = (official: boolean): SkillEntry[] =>
        lists.flat().filter((entry) => entry.videos?.[0].official === official)
      return { source: 'YouTube', entries: [...of(true), ...chosenVideos(game), ...of(false)] }
    }
  }
}
