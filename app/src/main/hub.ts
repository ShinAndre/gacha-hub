import type { IpcMain } from 'electron'
import type { Handlers } from './ipc'

/** What the page may call. The type keeps the list complete. */
const CHANNELS: Record<Exclude<keyof Handlers, 'startupRefresh' | 'refreshIfOld'>, true> = {
  getSettings: true,
  getSettingsFile: true,
  getWaitingForOldSettings: true,
  setSettings: true,
  setOwned: true,
  setSource: true,
  getCatalogue: true,
  previewGame: true,
  countBuilds: true,
  addGame: true,
  removeGame: true,
  getImageProgress: true,
  getSources: true,
  getSourcesNotLoaded: true,
  getRefreshing: true,
  exportData: true,
  importData: true,
  refreshAll: true,
  getSavedBuild: true,
  getBuild: true,
  getCosts: true,
  getBench: true,
  getStage: true,
  getSquads: true,
  getSquadSteps: true,
  getStageVideos: true,
  getVideoStart: true,
  linkAccount: true,
  openExternal: true,
  getCacheDir: true,
  openCacheDir: true,
  clearCache: true,
  listTracks: true,
  checkVideo: true,
  getMusicDir: true,
  chooseMusicDir: true,
  openMusicDir: true
}

/** Answers the page from the start: calls that come before the code behind them is loaded wait for it. */
export function registerHub(
  ipcMain: Pick<IpcMain, 'handle'>,
  backend: () => Promise<Handlers>
): void {
  for (const name of Object.keys(CHANNELS) as (keyof typeof CHANNELS)[])
    ipcMain.handle(`hub:${name}`, async (_event, ...args: unknown[]) => {
      const handler = (await backend())[name] as (...args: unknown[]) => Promise<unknown>
      return handler(...args)
    })
}
