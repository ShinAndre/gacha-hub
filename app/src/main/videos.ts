import { z } from 'zod'
import type { VideoFacts } from '../shared/music'
import { readCache, writeCache } from './cache'

// Who uploaded a video and whether it is a Short, from YouTube's public oEmbed: one request per video, then saved.
// The page youtube.com/shorts/<id> would be the direct test, but in Europe it answers with the consent page,
// which this app does not get around. oEmbed gives a Short an upright frame when asked for that same address.

const OEMBED = 'https://www.youtube.com/oembed'
const CACHE_ID = 'youtube.videos'
/** After a failure that is not about the single video, no more requests for this long. */
const PAUSE = 10 * 60_000

const AnswerSchema = z.object({
  author_name: z.string(),
  author_url: z.string(),
  width: z.number(),
  height: z.number()
})
const FactsSchema = z.record(
  z.string(),
  z.object({ author: z.string(), authorUrl: z.string(), short: z.boolean() })
)

export interface VideoChecker {
  /** null when there is no clear answer */
  check: (id: string) => Promise<VideoFacts | null>
  /** the cache folder was cleared */
  forget: () => void
}

export function createVideoChecker(
  cacheDir: string,
  getJson: (url: string) => Promise<unknown>
): VideoChecker {
  let known: Promise<Record<string, VideoFacts>> | null = null
  let saving: Promise<void> = Promise.resolve()
  let pausedUntil = 0
  /** answers of this run, unclear ones included */
  const asked = new Map<string, Promise<VideoFacts | null>>()

  const load = (): Promise<Record<string, VideoFacts>> =>
    (known ??= readCache(cacheDir, CACHE_ID, FactsSchema).then((c) => c?.data ?? {}))
  const save = (data: Record<string, VideoFacts>): Promise<void> =>
    (saving = saving.then(() =>
      writeCache(cacheDir, {
        providerId: CACHE_ID,
        sourceUrl: OEMBED,
        fetchedAt: new Date().toISOString(),
        data
      }).catch((e) => console.error('video facts not saved', e))
    ))

  const ask = async (id: string): Promise<VideoFacts | null> => {
    const data = await load()
    if (Object.hasOwn(data, id)) return data[id]
    // Requests to one host wait for each other: an earlier one may have failed by now.
    if (Date.now() < pausedUntil) {
      asked.delete(id)
      return null
    }
    try {
      const page = encodeURIComponent(`https://www.youtube.com/shorts/${id}`)
      const a = AnswerSchema.parse(await getJson(`${OEMBED}?format=json&url=${page}`))
      const facts = { author: a.author_name, authorUrl: a.author_url, short: a.height > a.width }
      data[id] = facts
      await save(data)
      return facts
    } catch (e) {
      const status = (e as { status?: number }).status
      const aboutThisVideo =
        e instanceof z.ZodError ||
        (status !== undefined && status >= 400 && status < 500 && status !== 429)
      if (!aboutThisVideo) {
        pausedUntil = Date.now() + PAUSE
        asked.delete(id)
      }
      return null
    }
  }
  return {
    check: async (id) => {
      if (typeof id !== 'string' || !/^[\w-]{11}$/.test(id)) return null
      const running = asked.get(id) ?? ask(id)
      asked.set(id, running)
      return running
    },
    forget: () => {
      known = null
      asked.clear()
    }
  }
}
