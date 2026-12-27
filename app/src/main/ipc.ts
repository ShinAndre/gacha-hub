import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { BrowserWindow } from 'electron'
import type { z } from 'zod'
import type { BuildCount, CatalogueGame, GamePreview } from '../shared/added-games'
import { isAddedId } from '../shared/added-id'
import { GAMES } from '../shared/games'
import { KNOWN_SOURCES } from '../shared/sources'
import type {
  Build,
  Character,
  AddedGameId,
  GameId,
  Showcase,
  SourceErrorCode,
  SourceKind,
  SourceState
} from '../shared/types'
import {
  enqueueSettings,
  fromShared,
  loadSettings,
  toShare,
  updateSettings,
  waitingForOldSettings,
  type Settings,
  type SettingsPatch
} from './settings'
import { ensureGameFolders, listLocalTracks } from './music'
import type { LocalTrack, VideoAnswer } from '../shared/music'
import { isDiskStuck } from '../shared/disk'
import { createVideoChecker } from './videos'
import { refreshAll } from './refresh'
import type { Provider } from './providers/types'
import { fetchBuffer, fetchJson, fetchText, sourceErrorCode } from './http'
import {
  BuildIndexSchema,
  BuildSchema,
  CachedBuildSchema,
  CharacterListSchema,
  BannerReportSchema,
  CodeReportSchema,
  FarmingGuideSchema,
  MaterialGuideSchema,
  ShowcaseSchema,
  SkillBookSchema,
  StageIndexSchema,
  TierListSchema
} from '../shared/schemas'
import { isStale } from '../shared/freshness'
import type { StageIndex } from '../shared/guides'
import { GAME_DATA } from '../shared/game-data'
import { buildPage } from '../shared/builds'
import { BUILD_SOURCES } from '../shared/sources'
import { mihomoUrl, mergeOwned, parseMihomo } from './providers/hsr/account-mihomo'
import { pendingDeletion, removeFolder } from './files'
import { moveOldCache, readCache, removeCacheOf, writeCache } from './cache'
import { characterImageUrls, forgetImageFailures, prefetchImages, type FetchBuf } from './images'
import { forgetOldData, stopBringing } from './user-data'
import { createStageGuide } from './stage-guide'
import { createBenchBook } from './bench-book'
import { createCostsBook } from './costs-book'

export async function openExternalChecked(
  url: string,
  open: (u: string) => Promise<void>
): Promise<void> {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    throw new Error(`invalid URL: ${url}`)
  }
  if (u.protocol !== 'https:') throw new Error('only https is allowed')
  await open(url)
}

/** Run a send; never throw (window may be closed/destroyed). */
export function safeEmit(send: () => void): void {
  try {
    send()
  } catch {
    /* ignore */
  }
}

type SavedSource = Pick<Provider<unknown>, 'id' | 'game' | 'kind' | 'label' | 'schema'>
const SAVED_SCHEMAS: Partial<Record<SourceKind, SavedSource['schema']>> = {
  characters: CharacterListSchema,
  tier: TierListSchema,
  build: BuildIndexSchema,
  codes: CodeReportSchema,
  banners: BannerReportSchema,
  farming: FarmingGuideSchema,
  materials: MaterialGuideSchema,
  stages: StageIndexSchema,
  skills: SkillBookSchema
}
/** What it takes to show the saved copies, also when the providers cannot be loaded. The account has its own way. */
export const savedSources = (): SavedSource[] =>
  GAMES.flatMap(({ id: game }) =>
    (KNOWN_SOURCES[game] ?? []).flatMap((s) => {
      const schema = SAVED_SCHEMAS[s.kind]
      return schema ? [{ ...s, game, schema }] : []
    })
  )

/** Failed attempts at loading the providers before the page is told. */
const LOAD_ATTEMPTS = 3

/** The app often stays open for the music: a refresh older than this is repeated. */
const OLD_REFRESH = 6 * 3_600_000
/** Sources that did not answer are asked again after this. */
const RETRY_UNREACHABLE = 30 * 60_000
/** How often the age is looked at; it also is when the window is used again. */
const AGE_CHECK = 10 * 60_000
/** The network is not back yet when the computer wakes up. */
const WAKING = 30_000

const ACCOUNT = 'hsr.account'
const GAME8 = 'https://game8.co'

/** Colors of the added games: none is that of a game of the app. */
const COLORS = [
  '#e8895a',
  '#5ac8b8',
  '#c98af0',
  '#8fc45a',
  '#f07aa8',
  '#5a9cf0',
  '#d8b84a',
  '#8a94f5'
]
const freeColor = (games: { color: string }[]): string =>
  COLORS.find((c) => !games.some((g) => g.color === c)) ?? COLORS[games.length % COLORS.length]

type Result<T> = { state: SourceState; data: T | null }

export interface IpcDeps {
  userData: string
  getWindow: () => BrowserWindow | null
  providers?: Provider<unknown>[]
  loadProviders?: () => Promise<Provider<unknown>[]>
  fetchBuf?: FetchBuf
  fetchJson?: <T>(url: string) => Promise<T>
  fetchText?: (url: string) => Promise<string>
  writeCache?: typeof writeCache
  /** music folder until the user picks one */
  defaultMusicDir?: string
  /** native folder dialog; null when cancelled */
  pickFolder?: (current: string) => Promise<string | null>
  /** shows a folder in Explorer; resolves to an error message, '' when it worked */
  openPath?: (path: string) => Promise<string>
  /** something that decides the colours of the window has been saved */
  onTheme?: (settings: Settings) => void
  /** false: pictures are only downloaded when they are looked at */
  prefetch?: boolean
  /** asks where to save a file; false when cancelled */
  saveFile?: (name: string, text: string) => Promise<boolean>
  /** asks for a file; its text, null when cancelled */
  openFile?: () => Promise<string | null>
  /** ms between two attempts of the startup refresh */
  settingsRetry?: number
}

// The return type is the list of handlers itself.
// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
export function createHandlers(deps: IpcDeps, openExternal: (u: string) => Promise<void>) {
  const settingsFile = join(deps.userData, 'settings.json')
  // Not "cache": on Windows that is Chromium's own "Cache" folder.
  const cacheDir = join(deps.userData, 'data')
  moveOldCache(join(deps.userData, 'cache'), cacheDir)
  const imagesDir = join(deps.userData, 'images')
  const snapshot = new Map<string, { state: SourceState; data: unknown }>()
  let inflight: Promise<void> | null = null
  /** the refresh that follows the running one */
  let next: Promise<void> | null = null
  /** first downloads of the games just added: they do not wait for the refresh of all the others */
  const adding = new Map<GameId, Promise<void>>()
  /** what did not answer to them while a refresh was running, which rewrites `unreachable` at its end */
  const lateUnreachable = new Set<string>()
  /** the running one is about some of the sources only */
  let partial = false
  /** when the last refresh ended, and the last one of all the sources; the second goes back to 0 when it could not start */
  let lastTry: number | null = null
  let lastFull = 0
  /** what did not answer the last time it was asked */
  let unreachable = new Set<string>()
  /** the same for the linked account, which the page also asks for by itself: the end of a refresh must not undo it */
  let accountUnreachable = false
  /** goes up when a source is switched on or off */
  let sourcesVersion = 0
  let startedWith = 0
  /** the latest account linked by hand, until it ends */
  let handLink: Promise<Result<Showcase>> | null = null
  /** accounts are saved one at a time: showcase and UID are in two files */
  let accountSaved: Promise<unknown> = Promise.resolve()
  /**
   * Image downloads with one progress count: every game adds a batch. It goes on until a refresh finds no
   * batch running, or "Clear cache" starts another.
   */
  const newRound = (): {
    running: Set<Set<string>>
    /** each image is in the total once, also when a refresh goes over it again */
    counted: Set<string>
    done: number
    total: number
  } => ({
    running: new Set(),
    counted: new Set(),
    done: 0,
    total: 0
  })
  let round = newRound()
  let imageProgress: { done: number; total: number } | null = null
  const fetchBuf = deps.fetchBuf ?? fetchBuffer
  const getJson = deps.fetchJson ?? fetchJson
  const getText = deps.fetchText ?? fetchText
  const videos = createVideoChecker(cacheDir, getJson)
  /** What the source answered since the last refresh, good or bad; one that did not answer is asked again. */
  const buildAnswers = new Map<string, Result<Build>>()
  const buildInflight = new Map<string, Promise<Result<Build>>>()
  const putCache = deps.writeCache ?? writeCache
  const send = (channel: string, ...values: unknown[]): void =>
    safeEmit(() => {
      const w = deps.getWindow()
      if (w && !w.isDestroyed()) w.webContents.send(channel, ...values)
    })
  const emitImages = (): void => send('hub:images', imageProgress)
  // Background prefetch after the characters of a game arrive; never blocks or throws. http.ts keeps to one
  // request at a time per host, also when games share one.
  // Only what is being downloaded is left out: a finished game may have failed images to try again.
  const startPrefetch = (chars: Character[]): void => {
    if (deps.prefetch === false) return
    const mine = round
    const batch = new Set(
      characterImageUrls(chars).filter((u) => ![...mine.running].some((b) => b.has(u)))
    )
    if (batch.size === 0) return
    const add = (done: number, total: number): void => {
      mine.done += done
      mine.total += total
      if (mine !== round) return // replaced by "Clear cache"
      imageProgress = { done: mine.done, total: mine.total }
      emitImages()
    }
    mine.running.add(batch)
    const again = [...batch].filter((u) => mine.counted.has(u)).length
    for (const u of batch) mine.counted.add(u)
    add(0, batch.size - again)
    let told = 0
    void prefetchImages(imagesDir, [...batch], fetchBuf, (finished) => {
      const now = Math.max(0, finished - again)
      add(now - told, 0)
      told = now
    })
      .catch((e) => console.error('image prefetch failed', e))
      .finally(() => mine.running.delete(batch))
  }
  /**
   * Keeps the state of a source for later and sends it to the page. One that has nothing to give any more, not even a
   * copy on disk, leaves what it had shown, with its date.
   */
  const publish = (state: SourceState, data: unknown): void => {
    // the game may have been removed while its sources were answering
    const game = state.providerId.split('.')[0]
    if (isAddedId(game) && !GAMES.some((g) => g.id === game)) return
    const before = snapshot.get(state.providerId)
    const shown =
      data === null && before && before.data !== null
        ? {
            state: { ...state, state: 'saved' as const, fetchedAt: before.state.fetchedAt },
            data: before.data
          }
        : { state, data }
    snapshot.set(state.providerId, shown)
    send('hub:source', shown.state, shown.data)
  }
  // Loaded when needed and not at the top: the parsers are the heaviest code of the app.
  const loadProviders =
    deps.loadProviders ??
    (async () =>
      deps.providers ??
      (await import('./providers/registry').then((r) =>
        GAMES.flatMap((g) => r.providersFor(g.id))
      )))
  let failedLoads = 0
  let sourcesNotLoaded = false
  const tellNotLoaded = (value: boolean): void => {
    if (value === sourcesNotLoaded) return
    sourcesNotLoaded = value
    send('hub:sourcesNotLoaded', value)
  }
  let refreshing = false
  const tellRefreshing = (value: boolean): void => {
    if (value === refreshing) return
    refreshing = value
    send('hub:refreshing', value)
  }
  const getProviders = async (): Promise<Provider<unknown>[]> => {
    try {
      const all = await loadProviders()
      failedLoads = 0
      tellNotLoaded(false)
      return all
    } catch (e) {
      if (++failedLoads >= LOAD_ATTEMPTS) tellNotLoaded(true)
      throw e
    }
  }
  let showing: Promise<void> | null = null
  /** Copies on disk of the sources that have shown nothing yet, while the network answers. */
  const showSaved = async (order: GameId[], sources: SavedSource[]): Promise<void> => {
    for (const p of order.flatMap((g) => sources.filter((q) => q.game === g))) {
      if (snapshot.has(p.id)) continue
      const saved = await readCache(cacheDir, p.id, p.schema)
      // the network may have answered during the reading
      if (saved && !snapshot.has(p.id))
        publish(
          {
            providerId: p.id,
            kind: p.kind,
            label: p.label,
            state: 'saved',
            fetchedAt: saved.fetchedAt
          },
          saved.data
        )
    }
  }
  /** folder the user picked, '' for the default one */
  const getPickedDir = async (): Promise<string> =>
    (await enqueueSettings(() => loadSettings(settingsFile))).music.dir
  const defaultMusicDir = deps.defaultMusicDir ?? join(deps.userData, 'music')
  const getMusicDir = async (): Promise<string> => (await getPickedDir()) || defaultMusicDir
  /** Another refresh as soon as the running one, if any, has ended. */
  const refreshAfter = (): Promise<void> =>
    (next ??= (inflight ?? Promise.resolve())
      .catch(() => undefined)
      .then(() => {
        const run = refresh()
        next = null
        return run
      }))
  /** Joins the running refresh, unless that one is about other sources. `only`: ids of the sources to ask. */
  const refresh = ({
    withAccount = true,
    only
  }: { withAccount?: boolean; only?: Set<string> } = {}): Promise<void> => {
    if (inflight) return startedWith === sourcesVersion && !partial ? inflight : refreshAfter()
    startedWith = sourcesVersion
    partial = only !== undefined
    const silent = new Set<string>()
    const note = (state: SourceState): void => {
      if (state.errorCode === 'unreachable') silent.add(state.providerId)
    }
    buildAnswers.clear()
    stageGuide.forget()
    costsBook.forget()
    benchBook.forget()
    forgetImageFailures()
    if (round.running.size === 0) round = newRound()
    inflight = (async () => {
      const s = await enqueueSettings(() => loadSettings(settingsFile))
      const enabled = (p: { id: string }): boolean => !s.disabledProviders.includes(p.id)
      const games = GAMES.map((g) => g.id)
      // Not waited for: a disk that does not answer must not hold the refresh. One at a time, for the same reason.
      showing ??= showSaved(
        [s.lastGame, ...games.filter((g) => g !== s.lastGame)],
        (deps.providers ?? savedSources()).filter(enabled)
      ).finally(() => (showing = null))
      const providers = (await getProviders()).filter(
        (p) => enabled(p) && (!only || only.has(p.id))
      )
      tellRefreshing(true)
      const account = withAccount && (!only || only.has(ACCOUNT)) ? relinkAccount() : undefined
      await refreshAll(games, s.lastGame, providers, cacheDir, (state, data) => {
        note(state)
        if (state.kind === 'characters' && state.state !== 'error' && Array.isArray(data))
          startPrefetch(data as Character[])
        publish(state, data)
      })
      await account
    })()
      .then(
        () => {
          unreachable = new Set([...silent, ...lateUnreachable])
          lateUnreachable.clear()
          if (!only) lastFull = Date.now()
        },
        (e) => {
          lastFull = 0
          throw e
        }
      )
      .finally(() => {
        inflight = null
        lastTry = Date.now()
        if (!next && adding.size === 0) tellRefreshing(false)
      })
    return inflight
  }
  /** The sources of a game just added, beside the refresh that may be running: http.ts keeps the sites in turn. */
  const downloadAdded = (id: GameId): Promise<void> => {
    const run = (adding.get(id) ?? Promise.resolve())
      .then(async () => {
        const s = await enqueueSettings(() => loadSettings(settingsFile))
        const providers = (await getProviders()).filter(
          (p) => p.game === id && !s.disabledProviders.includes(p.id)
        )
        tellRefreshing(true)
        await refreshAll([id], id, providers, cacheDir, (state, data) => {
          if (state.errorCode === 'unreachable')
            (inflight ? lateUnreachable : unreachable).add(state.providerId)
          if (state.kind === 'characters' && state.state !== 'error' && Array.isArray(data))
            startPrefetch(data as Character[])
          publish(state, data)
        })
      })
      .catch((e) => console.error(`${id} not downloaded`, e))
      .finally(() => {
        if (adding.get(id) === run) adding.delete(id)
        if (!inflight && !next && adding.size === 0) tellRefreshing(false)
      })
    adding.set(id, run)
    return run
  }
  /**
   * Keeps an app that stays open up to date. Does nothing before the first refresh or while one runs. `online`: the
   * connection is back, so what did not answer is asked at once.
   */
  const refreshIfOld = async (online = false): Promise<void> => {
    // the one that was running without a connection
    if (online) await inflight?.catch(() => undefined)
    if (lastTry === null || inflight || next) return
    const [sinceTry, sinceFull] = [Date.now() - lastTry, Date.now() - lastFull]
    if (!online && sinceTry >= 0 && sinceTry < RETRY_UNREACHABLE) return
    // negative after the clock was put back
    const old = sinceTry < 0 || sinceFull < 0 || sinceFull >= OLD_REFRESH
    const only = new Set([...unreachable, ...(accountUnreachable ? [ACCOUNT] : [])])
    if (!old && only.size === 0) return
    await refresh(old ? {} : { only }).catch((e) =>
      console.error('refresh not possible, trying again later', e)
    )
  }
  /** Goes on until the settings can be read and the providers loaded: a refresh fails only for them. */
  const startupRefresh = async (): Promise<void> => {
    for (let first = true; ; first = false) {
      try {
        // the page itself asks for the account when its game is open
        return await refresh({ withAccount: false })
      } catch (e) {
        if (first) console.error('refresh not possible yet, trying again', e)
        await new Promise((done) => setTimeout(done, deps.settingsRetry ?? 2000))
      }
    }
  }
  /**
   * Downloads again what was cleared; a refresh already running may have written part of it before. What the page has
   * goes first: a source that does not answer now has nothing left to show.
   */
  const refillCache = (): void => {
    snapshot.clear()
    send('hub:cleared')
    void refreshAfter().catch((e) => console.error('refresh after clearing the cache failed', e))
  }
  /** Null when the settings cannot be read right now. */
  const isDisabled = (providerId: string): Promise<boolean | null> =>
    enqueueSettings(() => loadSettings(settingsFile)).then(
      (s) => s.disabledProviders.includes(providerId),
      (e) => {
        console.error('settings not read', e)
        return null
      }
    )
  /** Downloads a showcase and saves nothing. When it fails the saved copy of the same UID is given back, if any. */
  const readShowcase = async (game: GameId, uid: string): Promise<Result<Showcase>> => {
    const providerId = `${game}.account`
    const fail = (error: string, errorCode?: SourceErrorCode): Result<Showcase> => ({
      state: {
        providerId,
        kind: 'account',
        label: 'Mihomo',
        state: 'error',
        error,
        ...(errorCode ? { errorCode } : {})
      },
      data: null
    })
    if (!GAMES.some((g) => g.id === game)) return fail('Unknown game.')
    if (game !== 'hsr') return fail('Account linking is not available for this game.')
    const disabled = await isDisabled(providerId)
    if (disabled === null) return fail(SETTINGS_UNREADABLE)
    if (disabled) return fail('Source disabled in Settings')
    if (typeof uid !== 'string' || !/^\d{9,10}$/.test(uid))
      return fail('Invalid UID: it must have 9 or 10 digits.')
    let message =
      'Could not read the showcase: check the UID, that the showcase is public in the game and that Mihomo is reachable.'
    let errorCode: SourceErrorCode | undefined
    try {
      const showcase = parseMihomo(await getJson<unknown>(mihomoUrl(uid)), uid)
      if (showcase.characters.length === 0) {
        message =
          'Empty or private showcase: add characters to the in-game profile showcase and try again'
      } else {
        const fetchedAt = new Date().toISOString()
        return {
          state: { providerId, kind: 'account', label: 'Mihomo', state: 'fresh', fetchedAt },
          data: showcase
        }
      }
    } catch (e) {
      console.error('account linking failed', e)
      errorCode = sourceErrorCode(e)
    }
    // Failed lookup: settings and cache stay untouched; hand back the cache for this uid if any.
    const cached = await readCache(cacheDir, providerId, ShowcaseSchema)
    if (cached?.data.uid !== uid) return fail(message, errorCode)
    return {
      state: { ...fail(message, errorCode).state, state: 'saved', fetchedAt: cached.fetchedAt },
      data: cached.data
    }
  }
  /** Runs when the accounts being saved have been. */
  const inTurn = <T>(run: () => Promise<T>): Promise<T> => {
    const mine = accountSaved.then(run)
    accountSaved = mine.catch(() => undefined)
    return mine
  }
  /**
   * Saves a showcase that has just been downloaded and shows it. With `again` the UID must still be the linked one:
   * false when it is not.
   */
  const saveShowcase = async (
    game: GameId,
    { state, data }: Result<Showcase>,
    again = false
  ): Promise<boolean> => {
    const { providerId, fetchedAt } = state
    if (!data || !fetchedAt) return false
    let replaced = false
    try {
      // Cache first, settings last: a failed write leaves uid and owned unchanged.
      await putCache(cacheDir, { providerId, sourceUrl: mihomoUrl(data.uid), fetchedAt, data })
      await updateSettings(settingsFile, (cur) => {
        replaced = again && cur.uid[game] !== data.uid
        if (replaced) return {}
        return {
          uid: { [game]: data.uid },
          owned: { [game]: mergeOwned(cur.owned[game] ?? [], data) }
        }
      })
    } catch (e) {
      console.error('showcase not saved', e)
      state.error = 'The showcase was read but could not be saved: link the account again later.'
    }
    return !replaced
  }
  /** UID of the linked account, unless its source is switched off. */
  const linkedUid = async (): Promise<string | undefined> => {
    const s = await enqueueSettings(() => loadSettings(settingsFile))
    return s.disabledProviders.includes(ACCOUNT) ? undefined : s.uid.hsr
  }
  const linkAccount = async (game: GameId, uid: string): Promise<Result<Showcase>> => {
    const r = await readShowcase(game, uid)
    await inTurn(async () => {
      if (r.state.state === 'fresh') {
        await saveShowcase(game, r)
        publish(r.state, r.data)
        accountUnreachable = false
      } else if (
        r.state.errorCode === 'unreachable' &&
        (await linkedUid().catch(() => undefined)) === uid
      )
        accountUnreachable = true
    })
    return r
  }
  /**
   * Downloads the showcase of the linked account again and shows how it went, unless another account has been linked
   * meanwhile.
   */
  const relinkAccount = async (): Promise<void> => {
    try {
      // one being linked by hand is the newest there can be
      if ((await handLink?.catch(() => null))?.state.state === 'fresh') return
      const uid = await linkedUid()
      if (!uid) {
        accountUnreachable = false
        return
      }
      const r = await readShowcase('hsr', uid)
      await inTurn(async () => {
        if ((await linkedUid()) !== uid) return
        if (r.state.state === 'fresh' && !(await saveShowcase('hsr', r, true))) return
        publish(r.state, r.data)
        accountUnreachable = r.state.errorCode === 'unreachable'
      })
    } catch (e) {
      console.error('linked account not updated', e)
    }
  }
  const stageGuide = createStageGuide({
    cacheDir,
    getText,
    writeCache: (c) => putCache(cacheDir, c),
    isDisabled,
    getIndex: async () =>
      (snapshot.get('ak.stages')?.data as StageIndex | null | undefined) ??
      (await readCache(cacheDir, 'ak.stages', StageIndexSchema))?.data
  })
  /** what the page shows goes first: on a full disk the copy is older, or missing */
  const latest = async <T>(id: string, schema: z.ZodType<T>): Promise<T | undefined> =>
    (snapshot.get(id)?.data as T | null | undefined) ??
    (await readCache(cacheDir, id, schema))?.data
  const getLargeText = async (url: string): Promise<string> =>
    (await fetchBuffer(url, { timeoutMs: 60_000, source: true })).toString('utf8')
  const benchBook = createBenchBook({
    cacheDir,
    getLargeText,
    writeCache: (c) => putCache(cacheDir, c),
    isDisabled,
    getRoster: (game) => latest(`${game}.characters`, CharacterListSchema)
  })
  const costsBook = createCostsBook({
    cacheDir,
    getText,
    getLargeText,
    writeCache: (c) => putCache(cacheDir, c),
    isDisabled,
    getRoster: (game) => latest(`${game}.characters`, CharacterListSchema),
    getBuildIndex: (game) => latest(BUILD_SOURCES[game].index, BuildIndexSchema)
  })
  let clearing: Promise<void> | null = null
  const clearCache = async (): Promise<void> => {
    await stopBringing(deps.userData)
    const removed = await Promise.allSettled([
      videos.clearing(() => removeFolder(cacheDir)),
      removeFolder(imagesDir)
    ])
    forgetImageFailures()
    // also the images a running batch had already saved are gone: the next refresh asks for all of them
    round = newRound()
    imageProgress = null
    emitImages()
    buildAnswers.clear()
    stageGuide.forget()
    costsBook.forget()
    benchBook.forget()
    // While a deletion goes on nothing can be saved.
    const pending = [cacheDir, imagesDir].flatMap((dir) => pendingDeletion(dir) ?? [])
    if (pending.length === 0) refillCache()
    else void Promise.allSettled(pending).then(refillCache)
    const reasons = removed.flatMap((r) => (r.status === 'rejected' ? [r.reason as unknown] : []))
    if (reasons.length > 0) throw reasons.find((e) => isDiskStuck(e)) ?? reasons[0]
    // now there is room for it on a disk that was full
    await forgetOldData(deps.userData)
  }
  const openFolder = async (dir: string): Promise<void> => {
    const error = await deps.openPath?.(dir)
    if (error) throw new Error(error)
  }
  /** After a change of the sources that are switched on. */
  const sourcesChanged = (saved: Settings): Settings => {
    sourcesVersion++
    return saved
  }
  const catalogueGame = async (id: AddedGameId): Promise<CatalogueGame> => {
    const { getCatalogue } = await import('./providers/added/catalogue')
    const found = isAddedId(id) && (await getCatalogue()).find((g) => g.id === id)
    if (!found) throw new Error('This game is not in the catalogue.')
    return found
  }
  const SETTINGS_UNREADABLE = 'The settings could not be read. Try again shortly.'
  return {
    getMusicDir,
    listTracks: async (game: GameId): Promise<LocalTrack[]> => {
      // reading the settings is what makes the added games known
      const picked = await getPickedDir()
      if (!GAMES.some((g) => g.id === game)) return []
      // The default folder may not have been created yet; a picked one that is missing is an error.
      return listLocalTracks(picked || defaultMusicDir, game, picked !== '')
    },
    checkVideo: (id: string): Promise<VideoAnswer> => videos.check(id),
    chooseMusicDir: async (): Promise<Settings> => {
      const dir = await deps.pickFolder?.(await getMusicDir())
      return dir ? updateSettings(settingsFile, { music: { dir } }) : loadSettings(settingsFile)
    },
    openMusicDir: async (): Promise<void> => {
      const dir = await getMusicDir()
      await ensureGameFolders(dir)
      await openFolder(dir)
    },
    /** folder of `data` and `images` */
    getCacheDir: async (): Promise<string> => deps.userData,
    openCacheDir: (): Promise<void> => openFolder(deps.userData),
    getImageProgress: async (): Promise<{ done: number; total: number } | null> => imageProgress,
    /** the page is told of changes with hub:sourcesNotLoaded */
    getSourcesNotLoaded: async (): Promise<boolean> => sourcesNotLoaded,
    /** the page is told of changes with hub:refreshing */
    getRefreshing: async (): Promise<boolean> => refreshing,
    getSources: async (): Promise<{ state: SourceState; data: unknown }[]> => [
      ...snapshot.values()
    ],
    getSettings: (): Promise<Settings> => loadSettings(settingsFile),
    /** getSettings gives defaults for now */
    getWaitingForOldSettings: (): Promise<boolean> => waitingForOldSettings(settingsFile),
    /** for the message shown when they cannot be read */
    getSettingsFile: async (): Promise<string> => settingsFile,
    setSettings: async (patch: SettingsPatch): Promise<Settings> => {
      // music:// serves what is in this folder, so only the native dialog may change it
      if (patch?.music && 'dir' in patch.music)
        throw new Error('the music folder is chosen in the dialog')
      if (patch && 'games' in patch) throw new Error('games are added and removed one at a time')
      const saved = await updateSettings(settingsFile, patch)
      if (['theme', 'followGame', 'light', 'lastGame'].some((k) => k in patch))
        deps.onTheme?.(saved)
      if (patch.disabledProviders) sourcesChanged(saved)
      return saved
    },
    /** One character at a time, on the list as it is when saving: account linking may be adding others. */
    setOwned: (game: GameId, characterId: string, owned: boolean): Promise<Settings> =>
      updateSettings(settingsFile, (cur) => {
        const others = (cur.owned[game] ?? []).filter((id) => id !== characterId)
        return { owned: { [game]: owned ? [...others, characterId] : others } }
      }),
    /** One source at a time, for the same reason. */
    setSource: (providerId: string, on: boolean): Promise<Settings> =>
      updateSettings(settingsFile, (cur) => {
        const others = cur.disabledProviders.filter((id) => id !== providerId)
        return { disabledProviders: on ? others : [...others, providerId] }
      }).then(sourcesChanged),
    /** Saves what a phone, or another computer, can read with importData. False when cancelled. */
    exportData: async (): Promise<boolean> => {
      const text = toShare(await enqueueSettings(() => loadSettings(settingsFile)))
      return (await deps.saveFile?.('gacha-hub-data.json', text)) ?? false
    },
    /** Settings and owned characters from such a file; null when cancelled. */
    importData: async (): Promise<Settings | null> => {
      const text = await deps.openFile?.()
      if (typeof text !== 'string') return null
      const saved = await updateSettings(settingsFile, () => fromShared(text))
      deps.onTheme?.(saved)
      sourcesChanged(saved)
      void refresh().catch((e) => console.error('refresh after an import failed', e))
      return saved
    },
    refreshAll: (): Promise<void> => refresh(),
    /** games that can be added */
    getCatalogue: async (): Promise<CatalogueGame[]> => {
      const { getCatalogue } = await import('./providers/added/catalogue')
      return getCatalogue()
    },
    /** what the sources have about one of them; null when they have no characters */
    previewGame: async (id: AddedGameId): Promise<GamePreview | null> => {
      const { previewGame } = await import('./providers/added')
      return previewGame(await catalogueGame(id))
    },
    /** the builds in the next pages of the game looked at last; null when it is another one */
    countBuilds: async (id: AddedGameId, from: number): Promise<BuildCount | null> => {
      if (!isAddedId(id) || !Number.isInteger(from) || from < 0) throw new Error('invalid count')
      const { countBuilds } = await import('./providers/added')
      return countBuilds(id, from)
    },
    addGame: async (id: AddedGameId): Promise<Settings> => {
      const { name } = await catalogueGame(id)
      const saved = await updateSettings(settingsFile, (cur) =>
        cur.games.some((g) => g.id === id)
          ? {}
          : { games: [...cur.games, { id, name, color: freeColor(cur.games) }] }
      )
      await ensureGameFolders(await getMusicDir()).catch((e) =>
        console.error('music folder of the game not created', e)
      )
      void downloadAdded(id)
      return saved
    },
    /** What the person did with it (characters owned, playlist) stays, for when it is added again. */
    removeGame: async (id: AddedGameId): Promise<Settings> => {
      if (!isAddedId(id)) throw new Error('only an added game can be removed')
      const saved = await updateSettings(settingsFile, (cur) => ({
        games: cur.games.filter((g) => g.id !== id),
        disabledProviders: cur.disabledProviders.filter((p) => !p.startsWith(`${id}.`)),
        ...(cur.lastGame === id ? { lastGame: 'hsr' as const } : {})
      }))
      const forget = (): Promise<void> => {
        if (GAMES.some((g) => g.id === id)) return Promise.resolve()
        for (const key of [...snapshot.keys()]) if (key.startsWith(`${id}.`)) snapshot.delete(key)
        costsBook.forget()
        benchBook.forget()
        for (const key of [...buildAnswers.keys()])
          if (key.startsWith(`${id}.`)) buildAnswers.delete(key)
        return removeCacheOf(cacheDir, id).catch((e) => console.error(`${id}: data not removed`, e))
      }
      await forget()
      // a refresh that is running may still write some of it
      void Promise.allSettled([inflight, adding.get(id)]).then(forget)
      return saved
    },
    startupRefresh,
    refreshIfOld,
    /** The copy on disk, to be shown while getBuild asks the source. */
    getSavedBuild: async (game: GameId, characterId: string): Promise<Result<Build> | null> => {
      if (!Object.hasOwn(BUILD_SOURCES, game) || typeof characterId !== 'string') return null
      const { index, label } = BUILD_SOURCES[game]
      const roster = snapshot.get(`${game}.characters`)?.data as Character[] | null | undefined
      if (!roster?.some((c) => c.id === characterId) || (await isDisabled(index)) !== false)
        return null
      const providerId = `${game}.build.${characterId}`
      const answered = buildAnswers.get(providerId)
      if (answered) return answered
      const cached = await readCache(cacheDir, providerId, CachedBuildSchema)
      return (
        cached && {
          state: {
            providerId,
            kind: 'build',
            label: isAddedId(game) ? cached.data.source : label,
            state: 'saved',
            fetchedAt: cached.fetchedAt
          },
          data: cached.data
        }
      )
    },
    getBuild: async (game: GameId, characterId: string): Promise<Result<Build>> => {
      const providerId = `${game}.build.${characterId}`
      const source = Object.hasOwn(BUILD_SOURCES, game) ? BUILD_SOURCES[game] : null
      const label = source?.label ?? ''
      /** builds of an added game come from two sites */
      const labelOf = (b: Build): string => (isAddedId(game) ? b.source : label)
      const fail = (error: string, errorCode?: SourceErrorCode): Result<Build> => ({
        state: {
          providerId,
          kind: 'build',
          label,
          state: 'error',
          error,
          ...(errorCode ? { errorCode } : {})
        },
        data: null
      })
      if (!source) return fail('Builds are not available for this game.')
      if (typeof characterId !== 'string' || !characterId) return fail('Invalid character.')
      const disabled = await isDisabled(source.index)
      if (disabled === null) return fail(SETTINGS_UNREADABLE)
      if (disabled) return fail('Source disabled in Settings', 'disabled')
      const pending = buildInflight.get(providerId)
      if (pending) return pending
      const run = (async (): Promise<Result<Build>> => {
        const answered = buildAnswers.get(providerId)
        if (answered) return answered
        const readChars = (): Promise<Character[] | undefined> =>
          latest(`${game}.characters`, CharacterListSchema)
        const readIndex = (): Promise<Record<string, string> | undefined> =>
          latest(source.index, BuildIndexSchema)
        let [chars, index] = [await readChars(), await readIndex()]
        const arriving = adding.get(game) ?? next ?? inflight
        if ((!chars || !index) && arriving) {
          await arriving.catch(() => undefined)
          ;[chars, index] = [await readChars(), await readIndex()]
        }
        if (!chars) return fail('The character list is not available yet. Try again shortly.')
        const char = chars.find((c) => c.id === characterId)
        if (!char) return fail('Unknown character.')
        const cached = await readCache(cacheDir, providerId, CachedBuildSchema)
        const saved = (error?: string, errorCode?: SourceErrorCode): Result<Build> | null =>
          cached
            ? {
                state: {
                  providerId,
                  kind: 'build',
                  label: labelOf(cached.data),
                  state: 'saved',
                  fetchedAt: cached.fetchedAt,
                  ...(error ? { error, errorCode } : {})
                },
                data: cached.data
              }
            : null
        const remember = (answer: Result<Build>): Result<Build> => {
          buildAnswers.set(providerId, answer)
          return answer
        }
        const url = isAddedId(game)
          ? `${source.url}/${encodeURIComponent(char.id)}`
          : buildPage(index ?? {}, char, chars, GAME_DATA[game].aliases)
        if (!url) return saved() ?? fail(`No build on ${label} yet`, 'not-found')
        // the index comes from a page: it may only lead to the site of the source
        if (!URL.canParse(url) || new URL(url).origin !== new URL(source.url).origin)
          return saved() ?? fail(`The build page is not on ${label}.`, 'layout')
        /** a second page the build needs did not answer: a later call asks again */
        let partMissing = false
        const getPart = (address: string): Promise<string> =>
          getText(address).catch((e) => {
            const status = (e as { status?: number }).status
            partMissing = status === undefined || status >= 500
            throw e
          })
        let html: string
        try {
          html = await getText(url)
          const { requireWholePage } = await import('./providers/page-date')
          requireWholePage(label, html)
        } catch (e) {
          console.error('build download failed', e)
          // Network error or 5xx: a later call may retry. Other HTTP errors (403, 404) count as attempted.
          const status = (e as { status?: number }).status
          const msg = `Could not update the build from ${label}: ${e instanceof Error ? e.message : String(e)}`
          const code = sourceErrorCode(e)
          const answer = saved(msg, code) ?? fail(msg, code)
          return status !== undefined && status < 500 ? remember(answer) : answer
        }
        try {
          const { parseBuild } = await import('./providers/builds')
          const { requireNoLostParts } = await import('./providers/builds/shared')
          let build: Build
          if (isAddedId(game)) {
            const { addedBuild } = await import('./providers/added')
            const other = index?.[char.name]
            const onGame8 = other && URL.canParse(other) && new URL(other).origin === GAME8
            build = await addedBuild(html, char, url, chars, getPart, onGame8 ? other : undefined)
          } else build = await parseBuild(html, char, url, getPart, cached?.data)
          BuildSchema.parse(build)
          const fetchedAt = new Date().toISOString()
          // after 30 days the page is believed: it may really have dropped something
          const sameSource = cached?.data.source === build.source || !isAddedId(game)
          if (cached && game !== 'hsr' && sameSource && !isStale(cached.fetchedAt, fetchedAt))
            requireNoLostParts(build, cached.data)
          await putCache(cacheDir, { providerId, sourceUrl: url, fetchedAt, data: build }).catch(
            (e) => console.error('build not saved in the cache', e)
          )
          const answer: Result<Build> = {
            state: { providerId, kind: 'build', label: labelOf(build), state: 'fresh', fetchedAt },
            data: build
          }
          return partMissing ? answer : remember(answer)
        } catch (e) {
          const none = (e as Error).name === 'NoBuildError'
          if (!none) console.error('invalid build', e)
          const msg = `Could not update the build from ${label}: ${e instanceof Error ? e.message : String(e)}`
          const code = none ? 'not-found' : sourceErrorCode(e)
          const answer = saved(msg, code) ?? fail(msg, code)
          return partMissing ? answer : remember(answer)
        }
      })().finally(() => {
        buildInflight.delete(providerId)
      })
      buildInflight.set(providerId, run)
      return run
    },
    getCosts: costsBook.getCosts,
    getBench: benchBook.getBench,
    getStage: stageGuide.getStage,
    getSquads: stageGuide.getSquads,
    getSquadSteps: stageGuide.getSquadSteps,
    getStageVideos: stageGuide.getStageVideos,
    getVideoStart: stageGuide.getVideoStart,
    linkAccount: (game: GameId, uid: string): Promise<Result<Showcase>> => {
      const mine = linkAccount(game, uid).finally(() => {
        if (handLink === mine) handLink = null
      })
      handLink = mine
      return mine
    },
    openExternal: (url: string): Promise<void> => openExternalChecked(url, openExternal),
    /** Asked again meanwhile (the settings page was left and opened again), it is the same one. */
    clearCache: (): Promise<void> => (clearing ??= clearCache().finally(() => (clearing = null)))
  }
}

export type Handlers = ReturnType<typeof createHandlers>

/** Refreshes an app that stays open: looks at the age when the window is used again and every now and then. */
export function keepFresh(
  handlers: Pick<Handlers, 'refreshIfOld'>,
  app: Pick<Electron.App, 'on'>,
  power: Pick<Electron.PowerMonitor, 'on'>
): void {
  let asleep = false
  let waking: NodeJS.Timeout | undefined
  const check = (): void => {
    if (!asleep) void handlers.refreshIfOld()
  }
  app.on('browser-window-focus', check)
  setInterval(check, AGE_CHECK)
  const sleep = (): void => {
    asleep = true
    clearTimeout(waking)
  }
  power.on('suspend', sleep)
  power.on('resume', () => {
    sleep()
    waking = setTimeout(() => {
      asleep = false
      check()
    }, WAKING)
  })
}

const SHARED_FILES = [{ name: 'Data of Gacha Hub', extensions: ['json'] }]

/** The handlers with the real dialogs and folders of Electron. */
export function createAppHandlers(deps: IpcDeps): Handlers {
  // Loaded here and not at the top: the tests import this file in plain Node, without Electron.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { app, dialog, powerMonitor, shell } = require('electron') as typeof import('electron')
  const handlers = createHandlers(
    {
      defaultMusicDir: join(app.getPath('music'), 'GachaHub'),
      openPath: (p) => shell.openPath(p),
      pickFolder: async (current) => {
        const options: Electron.OpenDialogOptions = {
          title: 'Music folder',
          defaultPath: current,
          properties: ['openDirectory', 'createDirectory']
        }
        const win = deps.getWindow()
        const r = await (win ? dialog.showOpenDialog(win, options) : dialog.showOpenDialog(options))
        return r.canceled ? null : (r.filePaths[0] ?? null)
      },
      saveFile: async (name, text) => {
        const options = {
          title: 'Save the data of Gacha Hub',
          defaultPath: join(app.getPath('documents'), name),
          filters: SHARED_FILES
        }
        const win = deps.getWindow()
        const r = await (win ? dialog.showSaveDialog(win, options) : dialog.showSaveDialog(options))
        if (r.canceled || !r.filePath) return false
        await writeFile(r.filePath, text)
        return true
      },
      openFile: async () => {
        const options: Electron.OpenDialogOptions = {
          title: 'Data of Gacha Hub',
          properties: ['openFile'],
          filters: SHARED_FILES
        }
        const win = deps.getWindow()
        const r = await (win ? dialog.showOpenDialog(win, options) : dialog.showOpenDialog(options))
        return r.canceled || !r.filePaths[0] ? null : readFile(r.filePaths[0], 'utf8')
      },
      ...deps
    },
    (u) => shell.openExternal(u)
  )
  keepFresh(handlers, app, powerMonitor)
  return handlers
}
