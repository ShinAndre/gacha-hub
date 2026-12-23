import { join } from 'node:path'
import type { BrowserWindow } from 'electron'
import { GAMES } from '../shared/games'
import { KNOWN_SOURCES } from '../shared/sources'
import type { Build, Character, GameId, Showcase, SourceErrorCode, SourceKind, SourceState } from '../shared/types'
import { enqueueSettings, loadSettings, updateSettings, type Settings, type SettingsPatch } from './settings'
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
  CodeReportSchema,
  ShowcaseSchema,
  TierListSchema
} from '../shared/schemas'
import { HSR_ALIASES, matchCharacter } from '../shared/names'
import { mihomoUrl, mergeOwned, parseMihomo } from './providers/hsr/account-mihomo'
import { pendingDeletion, removeFolder } from './files'
import { moveOldCache, readCache, writeCache } from './cache'
import { characterImageUrls, forgetImageFailures, prefetchImages, type FetchBuf } from './images'
import { forgetOldData, stopBringing } from './user-data'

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
  codes: CodeReportSchema
}
/** What it takes to show the saved copies, also when the providers cannot be loaded. The account has its own way. */
export const SAVED_SOURCES: SavedSource[] = GAMES.flatMap(({ id: game }) =>
  (KNOWN_SOURCES[game] ?? []).flatMap((s) => {
    const schema = SAVED_SCHEMAS[s.kind]
    return schema ? [{ ...s, game, schema }] : []
  })
)

/** Failed attempts at loading the providers before the page is told. */
const LOAD_ATTEMPTS = 3

type Result<T> = { state: SourceState; data: T | null }

// Stub: replaced by Task 10 (account).
export function stubResult<T>(game: GameId, suffix: 'account'): Result<T> {
  return {
    state: {
      providerId: `${game}.${suffix}`,
      kind: suffix,
      label: 'Unavailable',
      state: 'error',
      error: 'not implemented'
    },
    data: null
  }
}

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
  /** a theme has been saved */
  onTheme?: (theme: Settings['theme']) => void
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
  /** refresh due after "Clear cache" */
  let refill: Promise<void> | null = null
  /**
   * Image downloads with one progress count: every game adds a batch. It goes on until a refresh finds no
   * batch running, or "Clear cache" starts another.
   */
  const newRound = (): { running: Set<Set<string>>; done: number; total: number } => ({ running: new Set(), done: 0, total: 0 })
  let round = newRound()
  let imageProgress: { done: number; total: number } | null = null
  const fetchBuf = deps.fetchBuf ?? fetchBuffer
  const getJson = deps.fetchJson ?? fetchJson
  const getText = deps.fetchText ?? fetchText
  const videos = createVideoChecker(cacheDir, getJson)
  const buildAttempted = new Set<string>() // characterIds done this launch (success or non-network failure)
  const buildInflight = new Map<string, Promise<Result<Build>>>()
  const putCache = deps.writeCache ?? writeCache
  const emitImages = (): void =>
    safeEmit(() => {
      const w = deps.getWindow()
      if (w && !w.isDestroyed()) w.webContents.send('hub:images', imageProgress)
    })
  // Background prefetch after the characters of a game arrive; never blocks or throws. http.ts keeps to one
  // request at a time per host, also when games share one.
  // Only what is being downloaded is left out: a finished game may have failed images to try again.
  const startPrefetch = (chars: Character[]): void => {
    const mine = round
    const batch = new Set(characterImageUrls(chars).filter((u) => ![...mine.running].some((b) => b.has(u))))
    if (batch.size === 0) return
    const add = (done: number, total: number): void => {
      mine.done += done
      mine.total += total
      if (mine !== round) return // replaced by "Clear cache"
      imageProgress = { done: mine.done, total: mine.total }
      emitImages()
    }
    mine.running.add(batch)
    add(0, batch.size)
    let counted = 0
    void prefetchImages(imagesDir, [...batch], fetchBuf, (done) => {
      add(done - counted, 0)
      counted = done
    })
      .catch((e) => console.error('image prefetch failed', e))
      .finally(() => mine.running.delete(batch))
  }
  /** Keeps the state of a source for later and sends it to the page. */
  const publish = (state: SourceState, data: unknown): void => {
    snapshot.set(state.providerId, { state, data })
    safeEmit(() => {
      const w = deps.getWindow()
      if (w && !w.isDestroyed()) w.webContents.send('hub:source', state, data)
    })
  }
  // Loaded when needed and not at the top: the parsers are the heaviest code of the app.
  const loadProviders =
    deps.loadProviders ??
    (async () => deps.providers ?? (await import('./providers/registry').then((r) => GAMES.flatMap((g) => r.providersFor(g.id)))))
  let failedLoads = 0
  let sourcesNotLoaded = false
  const tellNotLoaded = (value: boolean): void => {
    if (value === sourcesNotLoaded) return
    sourcesNotLoaded = value
    safeEmit(() => {
      const w = deps.getWindow()
      if (w && !w.isDestroyed()) w.webContents.send('hub:sourcesNotLoaded', value)
    })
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
          { providerId: p.id, kind: p.kind, label: p.label, state: 'saved', fetchedAt: saved.fetchedAt },
          saved.data
        )
    }
  }
  /** folder the user picked, '' for the default one */
  const getPickedDir = async (): Promise<string> =>
    (await enqueueSettings(() => loadSettings(settingsFile))).music.dir
  const defaultMusicDir = deps.defaultMusicDir ?? join(deps.userData, 'music')
  const getMusicDir = async (): Promise<string> => (await getPickedDir()) || defaultMusicDir
  const refresh = (): Promise<void> => {
    if (inflight) return inflight
    forgetImageFailures()
    if (round.running.size === 0) round = newRound()
    inflight = (async () => {
      const s = await enqueueSettings(() => loadSettings(settingsFile))
      const enabled = (p: { id: string }): boolean => !s.disabledProviders.includes(p.id)
      const games = GAMES.map((g) => g.id)
      // Not waited for: a disk that does not answer must not hold the refresh. One at a time, for the same reason.
      showing ??= showSaved(
        [s.lastGame, ...games.filter((g) => g !== s.lastGame)],
        (deps.providers ?? SAVED_SOURCES).filter(enabled)
      ).finally(() => (showing = null))
      const providers = (await getProviders()).filter(enabled)
      await refreshAll(games, s.lastGame, providers, cacheDir, (state, data) => {
        if (state.kind === 'characters' && state.state !== 'error' && Array.isArray(data))
          startPrefetch(data as Character[])
        publish(state, data)
      })
    })().finally(() => {
      inflight = null
    })
    return inflight
  }
  /** Goes on until the settings can be read and the providers loaded: a refresh fails only for them. */
  const startupRefresh = async (): Promise<void> => {
    for (let first = true; ; first = false) {
      try {
        return await refresh()
      } catch (e) {
        if (first) console.error('refresh not possible yet, trying again', e)
        await new Promise((done) => setTimeout(done, deps.settingsRetry ?? 2000))
      }
    }
  }
  /** Downloads again what was cleared; a refresh already running may have written part of it before. */
  const refillCache = (): void => {
    refill ??= (inflight ?? Promise.resolve())
      .catch(() => undefined)
      .then(() => {
        const run = refresh()
        refill = null
        return run
      })
      .catch((e) => console.error('refresh after clearing the cache failed', e))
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
    buildAttempted.clear()
    // While a deletion goes on nothing can be saved.
    const pending = [cacheDir, imagesDir].flatMap((dir) => pendingDeletion(dir) ?? [])
    if (pending.length === 0) refillCache()
    else void Promise.allSettled(pending).then(refillCache)
    const reasons = removed.flatMap((r) => (r.status === 'rejected' ? [r.reason as unknown] : []))
    if (reasons.length > 0) throw reasons.find((e) => isDiskStuck(e)) ?? reasons[0]
    // now there is room for it on a disk that was full
    await forgetOldData(deps.userData)
  }
  const SETTINGS_UNREADABLE = 'The settings could not be read. Try again shortly.'
  return {
    getMusicDir,
    listTracks: async (game: GameId): Promise<LocalTrack[]> => {
      if (!GAMES.some((g) => g.id === game)) return []
      const picked = await getPickedDir()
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
      const error = await deps.openPath?.(dir)
      if (error) throw new Error(error)
    },
    getImageProgress: async (): Promise<{ done: number; total: number } | null> => imageProgress,
    /** the page is told of changes with hub:sourcesNotLoaded */
    getSourcesNotLoaded: async (): Promise<boolean> => sourcesNotLoaded,
    getSources: async (): Promise<{ state: SourceState; data: unknown }[]> => [...snapshot.values()],
    getSettings: (): Promise<Settings> => loadSettings(settingsFile),
    /** for the message shown when they cannot be read */
    getSettingsFile: async (): Promise<string> => settingsFile,
    setSettings: async (patch: SettingsPatch): Promise<Settings> => {
      // music:// serves what is in this folder, so only the native dialog may change it
      if (patch?.music && 'dir' in patch.music) throw new Error('the music folder is chosen in the dialog')
      const saved = await updateSettings(settingsFile, patch)
      if (patch.theme) deps.onTheme?.(saved.theme)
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
      }),
    refreshAll: refresh,
    startupRefresh,
    getBuild: async (game: GameId, characterId: string): Promise<Result<Build>> => {
      const providerId = `${game}.build.${characterId}`
      const fail = (error: string, errorCode?: SourceErrorCode): Result<Build> => ({
        state: { providerId, kind: 'build', label: 'Game8', state: 'error', error, ...(errorCode ? { errorCode } : {}) },
        data: null
      })
      if (!GAMES.some((g) => g.id === game) || game !== 'hsr') return fail('Builds are not available for this game.')
      if (typeof characterId !== 'string' || !characterId) return fail('Invalid character.')
      const disabled = await isDisabled('hsr.buildindex.game8')
      if (disabled === null) return fail(SETTINGS_UNREADABLE)
      if (disabled) return fail('Source disabled in Settings', 'disabled')
      const pending = buildInflight.get(characterId)
      if (pending) return pending
      const run = (async (): Promise<Result<Build>> => {
        const readChars = async (): Promise<Character[] | undefined> =>
          (await readCache(cacheDir, 'hsr.characters', CharacterListSchema))?.data
        const readIndex = async (): Promise<Record<string, string> | undefined> =>
          (await readCache(cacheDir, 'hsr.buildindex.game8', BuildIndexSchema))?.data
        let [chars, index] = [await readChars(), await readIndex()]
        const arriving = refill ?? inflight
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
                state: { providerId, kind: 'build', label: 'Game8', state: 'saved', fetchedAt: cached.fetchedAt, ...(error ? { error, errorCode } : {}) },
                data: cached.data
              }
            : null
        if (buildAttempted.has(characterId)) return saved() ?? fail('Build unavailable right now.')
        const [, url] = Object.entries(index ?? {}).find(([n]) => matchCharacter(n, [char], HSR_ALIASES)) ?? []
        if (!url) return saved() ?? fail('Build not available on Game8', 'not-found')
        let html: string
        try {
          html = await getText(url)
          const { requireWholePage } = await import('./providers/page-date')
          requireWholePage('Game8', html)
        } catch (e) {
          console.error('build download failed', e)
          // Network error or 5xx: a later call may retry. Other HTTP errors (403, 404) count as attempted.
          const status = (e as { status?: number }).status
          if (status !== undefined && status < 500) buildAttempted.add(characterId)
          const msg = `Could not update the build from Game8: ${e instanceof Error ? e.message : String(e)}`
          const code = sourceErrorCode(e)
          return saved(msg, code) ?? fail(msg, code)
        }
        buildAttempted.add(characterId)
        try {
          const { parseGame8Build } = await import('./providers/hsr/build-game8')
          const build = parseGame8Build(html, characterId, url)
          // Partial layout drift must not overwrite a full cache.
          if (!build.variants.length || build.variants.some((v) => !v.sets.length || !Object.keys(v.mainStats).length))
            throw new Error('Game8 page has no complete build section (layout changed?)')
          BuildSchema.parse(build)
          const fetchedAt = new Date().toISOString()
          await putCache(cacheDir, { providerId, sourceUrl: url, fetchedAt, data: build }).catch((e) => {
            console.error('build not saved in the cache', e)
            buildAttempted.delete(characterId) // no copy to show next time: download again
          })
          return { state: { providerId, kind: 'build', label: 'Game8', state: 'fresh', fetchedAt }, data: build }
        } catch (e) {
          console.error('invalid build', e)
          const msg = `Could not update the build from Game8: ${e instanceof Error ? e.message : String(e)}`
          return saved(msg, 'layout') ?? fail(msg, 'layout')
        }
      })().finally(() => {
        buildInflight.delete(characterId)
      })
      buildInflight.set(characterId, run)
      return run
    },
    linkAccount: async (game: GameId, uid: string): Promise<Result<Showcase>> => {
      const providerId = `${game}.account`
      const fail = (error: string, data: Showcase | null = null): Result<Showcase> => ({
        state: { providerId, kind: 'account', label: 'Mihomo', state: 'error', error },
        data
      })
      if (!GAMES.some((g) => g.id === game)) return fail('Unknown game.')
      if (game !== 'hsr') return fail('Account linking is not available for this game.')
      const disabled = await isDisabled(providerId)
      if (disabled === null) return fail(SETTINGS_UNREADABLE)
      if (disabled) return fail('Source disabled in Settings')
      if (typeof uid !== 'string' || !/^\d{9,10}$/.test(uid))
        return fail('Invalid UID: it must have 9 or 10 digits.')
      const url = mihomoUrl(uid)
      let message =
        'Could not read the showcase: check the UID, that the showcase is public in the game and that Mihomo is reachable.'
      let showcase: Showcase
      try {
        showcase = parseMihomo(await getJson<unknown>(url), uid)
        if (showcase.characters.length === 0) {
          message =
            'Empty or private showcase: add characters to the in-game profile showcase and try again'
          throw new Error('showcase has no characters')
        }
      } catch (e) {
        console.error('account linking failed', e)
        // Failed lookup: settings and cache stay untouched; hand back the cache for this uid if any.
        const cached = await readCache(cacheDir, providerId, ShowcaseSchema)
        if (cached && cached.data.uid === uid)
          return {
            state: {
              providerId,
              kind: 'account',
              label: 'Mihomo',
              state: 'saved',
              fetchedAt: cached.fetchedAt,
              error: message
            },
            data: cached.data
          }
        return fail(message)
      }
      const fetchedAt = new Date().toISOString()
      const state: SourceState = { providerId, kind: 'account', label: 'Mihomo', state: 'fresh', fetchedAt }
      try {
        // Cache first, settings last: a failed write leaves uid and owned unchanged.
        await putCache(cacheDir, { providerId, sourceUrl: url, fetchedAt, data: showcase })
        await updateSettings(settingsFile, (cur) => ({
          uid: { [game]: uid },
          owned: { [game]: mergeOwned(cur.owned[game] ?? [], showcase) }
        }))
      } catch (e) {
        console.error('showcase not saved', e)
        state.error = 'The showcase was read but could not be saved: link the account again later.'
      }
      return { state, data: showcase }
    },
    openExternal: (url: string): Promise<void> => openExternalChecked(url, openExternal),
    /** Asked again meanwhile (the settings page was left and opened again), it is the same one. */
    clearCache: (): Promise<void> => (clearing ??= clearCache().finally(() => (clearing = null)))
  }
}

export type Handlers = ReturnType<typeof createHandlers>

/** The handlers with the real dialogs and folders of Electron. */
export function createAppHandlers(deps: IpcDeps): Handlers {
  // Loaded here and not at the top: the tests import this file in plain Node, without Electron.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { app, dialog, shell } = require('electron') as typeof import('electron')
  return createHandlers(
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
      ...deps
    },
    (u) => shell.openExternal(u)
  )
}
