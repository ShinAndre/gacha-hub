import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import type { BrowserWindow } from 'electron'
import { GAMES } from '../shared/games'
import type { Build, GameId, Showcase, SourceState } from '../shared/types'
import { loadSettings, saveSettings, type Settings } from './settings'
import { refreshAll } from './refresh'
import { providersFor } from './providers/registry'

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

// Stubs: replaced by Task 8 (build) and Task 10 (account).
export function stubResult<T>(game: GameId, suffix: 'build' | 'account'): Result<T> {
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
}

export function createHandlers(deps: IpcDeps, openExternal: (u: string) => Promise<void>) {
  const settingsFile = join(deps.userData, 'settings.json')
  const cacheDir = join(deps.userData, 'cache')
  const imagesDir = join(deps.userData, 'images')
  return {
    getSettings: (): Promise<Settings> => loadSettings(settingsFile),
    setSettings: async (patch: Partial<Settings>): Promise<Settings> => {
      const next = { ...(await loadSettings(settingsFile)), ...patch }
      await saveSettings(settingsFile, next)
      return next
    },
    refreshAll: async (): Promise<void> => {
      const s = await loadSettings(settingsFile)
      const providers = GAMES.flatMap((g) => providersFor(g.id))
      await refreshAll(
        GAMES.map((g) => g.id),
        s.lastGame,
        providers,
        cacheDir,
        (state, data) =>
          safeEmit(() => {
            const w = deps.getWindow()
            if (w && !w.isDestroyed()) w.webContents.send('hub:source', state, data)
          }),
        s.disabledProviders
      )
    },
    getBuild: async (game: GameId, characterId: string): Promise<Result<Build>> => {
      void characterId
      return stubResult<Build>(game, 'build')
    },
    linkAccount: async (game: GameId, uid: string): Promise<Result<Showcase>> => {
      void uid
      return stubResult<Showcase>(game, 'account')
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
  ipcMain.handle('hub:refreshAll', () => h.refreshAll())
  ipcMain.handle('hub:getBuild', (_e, g: GameId, id: string) => h.getBuild(g, id))
  ipcMain.handle('hub:linkAccount', (_e, g: GameId, uid: string) => h.linkAccount(g, uid))
  ipcMain.handle('hub:openExternal', (_e, url: string) => h.openExternal(url))
  ipcMain.handle('hub:clearCache', () => h.clearCache())
  return h
}
