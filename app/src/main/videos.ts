import { z } from 'zod'
import {
  isOfficialMusic,
  KNOWN_EXCLUDED,
  OFFICIAL_PLAYLISTS,
  type VideoAnswer,
  type VideoFacts
} from '../shared/music'
import { checkCache, writeCache } from './cache'
import { CLEAR_LIMITS, within } from './files'

// Who uploaded a video and whether it is a Short, from YouTube's public oEmbed: one request per video, then saved.
// The page youtube.com/shorts/<id> would be the direct test, but in Europe it answers with the consent page,
// which this app does not get around. oEmbed gives a Short an upright frame when asked for that same address.

const OEMBED = 'https://www.youtube.com/oembed'
const CACHE_ID = 'youtube.videos'
/** After a failure that is not about the single video, no more requests for this long. */
const PAUSE = 10 * 60_000
/** 403 answers in a row after which YouTube is refusing us, not the videos. */
const MAX_REFUSED = 3
/** The first requests go out at once, the following ones one every GAP ms. */
const BURST = 5
const GAP = 300
/** Exclusions older than this are asked for again; the renderer comes back for the answer after RECHECK ms. */
const MAX_AGE = 30 * 24 * 60 * 60_000
const RECHECK = 30_000

const AnswerSchema = z.object({
  author_name: z.string(),
  author_url: z.string(),
  width: z.number(),
  height: z.number()
})
const EntrySchema = z.object({
  author: z.string(),
  authorUrl: z.string(),
  short: z.boolean(),
  checkedAt: z.iso.datetime()
})
type Entries = Record<string, z.infer<typeof EntrySchema>>

const isExcluded = (video: VideoFacts): boolean =>
  !Object.values(OFFICIAL_PLAYLISTS)
    .flatMap((p) => p ?? [])
    .some((p) => isOfficialMusic(video, p))

export interface VideoChecker {
  check: (id: string) => Promise<VideoAnswer>
  /** Runs `remove`, which deletes the cache folder: no old answer survives it. */
  clearing: <T>(remove: () => Promise<T>) => Promise<T>
}

export function createVideoChecker(
  cacheDir: string,
  getJson: (url: string) => Promise<unknown>,
  {
    now = Date.now,
    sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
  } = {}
): VideoChecker {
  /** goes up when the cache is cleared: what began before must not be saved after */
  let generation = 0
  let entries: Promise<Entries> | null = null
  /** answers of this run: added to the saved ones, which cannot always be read at once */
  let learnt: Entries = {}
  let readAgainAt = 0
  let saving: Promise<unknown> = Promise.resolve()
  let turn: Promise<void> = Promise.resolve()
  let credit = BURST
  let creditAt = now()
  let pausedUntil = 0
  let refusedInRow = 0
  /** refused once, asked again after this time */
  const refused = new Map<string, number>()
  /** no clear answer in this run */
  const unclear = new Set<string>()
  const pending = new Map<string, Promise<VideoAnswer>>()

  const read = (): Promise<Entries> =>
    checkCache(cacheDir, CACHE_ID, z.record(z.string(), EntrySchema)).then((c) => c?.data ?? {})
  /** Keeps what is being read, unless the disk does not answer: then it is read again later. */
  const keep = (reading: Promise<Entries>): void => {
    entries = reading
    reading.catch(() => {
      if (entries !== reading) return
      entries = null
      readAgainAt = now() + RECHECK
    })
  }
  /** null while the saved answers are unknown: the file must not be written then */
  const load = async (): Promise<Entries | null> => {
    if (!entries && now() < readAgainAt) return null
    if (!entries) keep(read())
    const saved = await entries!.catch(() => null)
    return saved && Object.assign(saved, learnt)
  }
  const save = (data: Entries, from: number): Promise<unknown> =>
    (saving = saving.then(async () => {
      if (from !== generation) return
      await writeCache(cacheDir, {
        providerId: CACHE_ID,
        sourceUrl: OEMBED,
        fetchedAt: new Date(now()).toISOString(),
        data
      }).catch((e) => console.error('video facts not saved', e))
    }))

  const waitForTurn = (): Promise<void> =>
    (turn = turn.then(async () => {
      if (now() < pausedUntil) return
      credit = Math.min(BURST, credit + (now() - creditAt) / GAP)
      creditAt = now()
      if (credit < 1) {
        await sleep(Math.ceil((1 - credit) * GAP))
        credit = 1
        creditAt = now()
      }
      credit--
    }))
  const pause = (): void => {
    pausedUntil = now() + PAUSE
    refusedInRow = 0
  }

  const request = async (id: string): Promise<VideoAnswer> => {
    const from = generation
    await waitForTurn()
    // Requests wait for each other: an earlier one may have failed by now.
    if (now() < pausedUntil) return { facts: null, retryIn: pausedUntil - now() }
    try {
      const page = encodeURIComponent(`https://www.youtube.com/shorts/${id}`)
      const a = AnswerSchema.parse(await getJson(`${OEMBED}?format=json&url=${page}`))
      const facts = { author: a.author_name, authorUrl: a.author_url, short: a.height > a.width }
      refusedInRow = 0
      refused.delete(id)
      if (from === generation) {
        learnt[id] = { ...facts, checkedAt: new Date(now()).toISOString() }
        const data = await load()
        if (data) await save(data, from)
      }
      return { facts }
    } catch (e) {
      const status = (e as { status?: number }).status
      if (status === 403) {
        const again = refused.has(id)
        if (again) unclear.add(id)
        else refused.set(id, now() + PAUSE)
        if (++refusedInRow >= MAX_REFUSED) pause()
        return again ? { facts: null } : { facts: null, retryIn: PAUSE }
      }
      const aboutThisVideo =
        e instanceof z.ZodError ||
        (status !== undefined && status >= 400 && status < 500 && status !== 429)
      if (aboutThisVideo) {
        refusedInRow = 0
        unclear.add(id)
        return { facts: null }
      }
      pause()
      return { facts: null, retryIn: PAUSE }
    }
  }

  const check = async (id: string): Promise<VideoAnswer> => {
    if (typeof id !== 'string' || !/^[\w-]{11}$/.test(id)) return { facts: null }
    const data = (await load()) ?? learnt
    const entry = Object.hasOwn(data, id)
      ? data[id]
      : Object.hasOwn(KNOWN_EXCLUDED, id)
        ? KNOWN_EXCLUDED[id]
        : undefined
    const facts = entry
      ? { author: entry.author, authorUrl: entry.authorUrl, short: entry.short }
      : null
    const stale = entry && isExcluded(entry) && now() - Date.parse(entry.checkedAt) > MAX_AGE
    if ((entry && !stale) || unclear.has(id)) return { facts }

    const waitUntil = Math.max(pausedUntil, refused.get(id) ?? 0)
    if (now() < waitUntil) return { facts, retryIn: waitUntil - now() }
    let running = pending.get(id)
    if (!running) {
      running = request(id).finally(() => pending.delete(id))
      pending.set(id, running)
    }
    // The old verdict holds until there is a new one.
    return facts ? { facts, retryIn: RECHECK } : running
  }

  const clearing = <T>(remove: () => Promise<T>): Promise<T> => {
    generation++
    refused.clear()
    unclear.clear()
    pending.clear()
    learnt = {}
    const removed = within(
      CLEAR_LIMITS.writes,
      'the facts about the videos are still being saved',
      saving
    ).then(remove)
    // checks that start meanwhile wait, so they cannot read the old file
    // the old facts were to be deleted: when that fails they are not saved again either
    keep(removed.then(read, () => ({})))
    return removed
  }
  return { check, clearing }
}
