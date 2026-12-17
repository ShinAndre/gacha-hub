import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import type { BrowserWindow } from 'electron'
import { GAMES } from '../shared/games'
import type { Build, Character, GameId, Showcase, SourceState } from '../shared/types'
import { loadSettings, updateSettings, type Settings } from './settings'
import { refreshAll } from './refresh'
import { providersFor } from './providers/registry'
import type { Provider } from './providers/types'
import { characterImageUrls } from './providers/hsr/characters'
import { fetchBuffer, fetchJson, fetchText } from './http'
import { parseGame8Build } from './providers/hsr/build-game8'
import { BuildSchema } from '../shared/schemas'
import { HSR_ALIASES, matchCharacter } from '../shared/names'
import { mihomoUrl, mergeOwned, parseMihomo } from './providers/hsr/account-mihomo'
import { readCache, writeCache } from './cache'
import { prefetchImages, type FetchBuf } from './images'

export async function openExternalChecked(
  url: string,
  open: (u: string) => Promise<void>
): Promise<void> {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    throw new Error(`URL non valido: ${url}`)
  }
  if (u.protocol !== 'https:') throw new Error('solo https consentito')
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

type Result<T> = { state: SourceState; data: T | null }

// Stub: replaced by Task 10 (account).
export function stubResult<T>(game: GameId, suffix: 'account'): Result<T> {
  return {
    state: {
      providerId: `${game}.${suffix}`,
      kind: suffix,
      label: 'Non disponibile',
      state: 'error',
      error: 'non implementato'
    },
    data: null
  }
}

export interface IpcDeps {
  userData: string
  getWindow: () => BrowserWindow | null
  providers?: Provider<unknown>[]
  fetchBuf?: FetchBuf
  fetchJson?: <T>(url: string) => Promise<T>
  fetchText?: (url: string) => Promise<string>
  writeCache?: typeof writeCache
}

export function createHandlers(deps: IpcDeps, openExternal: (u: string) => Promise<void>) {
  const settingsFile = join(deps.userData, 'settings.json')
  const cacheDir = join(deps.userData, 'cache')
  const imagesDir = join(deps.userData, 'images')
  const snapshot = new Map<string, { state: SourceState; data: unknown }>()
  let inflight: Promise<void> | null = null
  let prefetching = false
  let imageProgress: { done: number; total: number } | null = null
  const fetchBuf = deps.fetchBuf ?? fetchBuffer
  const getJson = deps.fetchJson ?? fetchJson
  const getText = deps.fetchText ?? fetchText
  const buildAttempted = new Set<string>() // `${characterId}`: one download per launch
  const putCache = deps.writeCache ?? writeCache
  const emitImages = (): void =>
    safeEmit(() => {
      const w = deps.getWindow()
      if (w && !w.isDestroyed()) w.webContents.send('hub:images', imageProgress)
    })
  // Background prefetch after a successful hsr.characters refresh; never blocks or throws.
  const startPrefetch = (chars: Character[]): void => {
    if (prefetching) return
    prefetching = true
    const urls = characterImageUrls(chars)
    imageProgress = { done: 0, total: new Set(urls).size }
    emitImages()
    void prefetchImages(imagesDir, urls, fetchBuf, (done, total) => {
      imageProgress = { done, total }
      emitImages()
    })
      .catch((e) => console.error('prefetch immagini fallito', e))
      .finally(() => {
        prefetching = false
      })
  }
  return {
    getImageProgress: async (): Promise<{ done: number; total: number } | null> => imageProgress,
    getSources: async (): Promise<{ state: SourceState; data: unknown }[]> => [...snapshot.values()],
    getSettings: (): Promise<Settings> => loadSettings(settingsFile),
    setSettings: (patch: Partial<Settings>): Promise<Settings> =>
      updateSettings(settingsFile, patch),
    refreshAll: (): Promise<void> => {
      if (inflight) return inflight
      inflight = (async () => {
        const s = await loadSettings(settingsFile)
        const providers = deps.providers ?? GAMES.flatMap((g) => providersFor(g.id))
        await refreshAll(
        GAMES.map((g) => g.id),
        s.lastGame,
        providers,
        cacheDir,
        (state, data) => {
          snapshot.set(state.providerId, { state, data })
          if (state.providerId === 'hsr.characters' && state.state !== 'error' && Array.isArray(data))
            startPrefetch(data as Character[])
          safeEmit(() => {
            const w = deps.getWindow()
            if (w && !w.isDestroyed()) w.webContents.send('hub:source', state, data)
          })
        },
        s.disabledProviders
        )
      })().finally(() => {
        inflight = null
      })
      return inflight
    },
    getBuild: async (game: GameId, characterId: string): Promise<Result<Build>> => {
      const providerId = `${game}.build.${characterId}`
      const fail = (error: string, data: Build | null = null): Result<Build> => ({
        state: { providerId, kind: 'build', label: 'Game8', state: 'error', error },
        data
      })
      if (!GAMES.some((g) => g.id === game) || game !== 'hsr') return fail('Build non disponibile per questo gioco.')
      if (typeof characterId !== 'string' || !characterId) return fail('Personaggio non valido.')
      const chars = (await readCache<Character[]>(cacheDir, 'hsr.characters'))?.data
      if (!Array.isArray(chars)) return fail('Elenco personaggi non ancora disponibile: riprova tra poco.')
      const char = chars.find((c) => c.id === characterId)
      if (!char) return fail('Personaggio sconosciuto.')
      const cached = await readCache<Build>(cacheDir, providerId)
      const saved = (error?: string): Result<Build> | null =>
        cached
          ? {
              state: { providerId, kind: 'build', label: 'Game8', state: 'saved', fetchedAt: cached.fetchedAt, ...(error ? { error } : {}) },
              data: cached.data
            }
          : null
      if (buildAttempted.has(characterId)) return saved() ?? fail('Build non disponibile al momento.')
      const index = (await readCache<Record<string, string>>(cacheDir, 'hsr.buildindex.game8'))?.data ?? {}
      const name = Object.keys(index).find((n) => matchCharacter(n, [char], HSR_ALIASES))
      if (!name) return saved() ?? fail('Build non disponibile su Game8')
      buildAttempted.add(characterId)
      const url = index[name]
      try {
        const build = parseGame8Build(await getText(url), characterId, url)
        if (!build.weapons.length && !build.sets.length && !build.teams.length)
          throw new Error('pagina Game8 senza sezione build (layout cambiato?)')
        BuildSchema.parse(build)
        const fetchedAt = new Date().toISOString()
        await putCache(cacheDir, { providerId, sourceUrl: url, fetchedAt, data: build })
        return { state: { providerId, kind: 'build', label: 'Game8', state: 'fresh', fetchedAt }, data: build }
      } catch (e) {
        console.error('build non scaricata', e)
        const msg = 'Impossibile aggiornare la build da Game8: mostro la copia salvata se presente.'
        return saved(msg) ?? fail('Impossibile scaricare la build da Game8.')
      }
    },
    linkAccount: async (game: GameId, uid: string): Promise<Result<Showcase>> => {
      const providerId = `${game}.account`
      const fail = (error: string, data: Showcase | null = null): Result<Showcase> => ({
        state: { providerId, kind: 'account', label: 'Mihomo', state: 'error', error },
        data
      })
      if (!GAMES.some((g) => g.id === game)) return fail('Gioco non riconosciuto.')
      if (game !== 'hsr') return fail('Collegamento account non disponibile per questo gioco.')
      if (typeof uid !== 'string' || !/^\d{9,10}$/.test(uid))
        return fail('UID non valido: servono 9 o 10 cifre.')
      const url = mihomoUrl(uid)
      let message =
        "Impossibile leggere la vetrina: controlla l'UID, che la vetrina sia pubblica nel gioco e che Mihomo sia raggiungibile."
      try {
        const showcase = parseMihomo(await getJson<unknown>(url), uid)
        if (showcase.characters.length === 0) {
          message =
            'Vetrina vuota o privata: mostra i personaggi nella vetrina del profilo in gioco e riprova'
          throw new Error('vetrina senza personaggi')
        }
        const fetchedAt = new Date().toISOString()
        // Cache first, settings last: a failed write leaves uid and owned unchanged.
        await putCache(cacheDir, { providerId, sourceUrl: url, fetchedAt, data: showcase })
        const cur = await loadSettings(settingsFile)
        await updateSettings(settingsFile, {
          uid: { [game]: uid },
          owned: { [game]: mergeOwned(cur.owned[game] ?? [], showcase) }
        })
        return {
          state: { providerId, kind: 'account', label: 'Mihomo', state: 'fresh', fetchedAt },
          data: showcase
        }
      } catch (e) {
        console.error('collegamento account fallito', e)
        // Failed lookup: settings and cache stay untouched; hand back the cache for this uid if any.
        const cached = await readCache<Showcase>(cacheDir, providerId)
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
    },
    openExternal: (url: string): Promise<void> => openExternalChecked(url, openExternal),
    clearCache: async (): Promise<void> => {
      await rm(cacheDir, { recursive: true, force: true })
      await rm(imagesDir, { recursive: true, force: true })
    }
  }
}

export function registerIpc(deps: IpcDeps): ReturnType<typeof createHandlers> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { ipcMain, shell } = require('electron') as typeof import('electron')
  const h = createHandlers(deps, (u) => shell.openExternal(u))
  ipcMain.handle('hub:getSettings', () => h.getSettings())
  ipcMain.handle('hub:setSettings', (_e, patch: Partial<Settings>) => h.setSettings(patch))
  ipcMain.handle('hub:getImageProgress', () => h.getImageProgress())
  ipcMain.handle('hub:getSources', () => h.getSources())
  ipcMain.handle('hub:refreshAll', () => h.refreshAll())
  ipcMain.handle('hub:getBuild', (_e, g: GameId, id: string) => h.getBuild(g, id))
  ipcMain.handle('hub:linkAccount', (_e, g: GameId, uid: string) => h.linkAccount(g, uid))
  ipcMain.handle('hub:openExternal', (_e, url: string) => h.openExternal(url))
  ipcMain.handle('hub:clearCache', () => h.clearCache())
  return h
}
