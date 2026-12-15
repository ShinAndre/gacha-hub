import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import type { Build, GameId, Showcase, SourceState } from '../shared/types'
import type { Settings } from '../main/settings'

const hub = {
  getSettings: (): Promise<Settings> => ipcRenderer.invoke('hub:getSettings'),
  setSettings: (patch: Partial<Settings>): Promise<Settings> =>
    ipcRenderer.invoke('hub:setSettings', patch),
  onSource: (cb: (s: SourceState, data: unknown) => void): (() => void) => {
    const listener = (_e: unknown, s: SourceState, data: unknown): void => cb(s, data)
    ipcRenderer.on('hub:source', listener)
    return () => {
      ipcRenderer.removeListener('hub:source', listener)
    }
  },
  refreshAll: (): Promise<void> => ipcRenderer.invoke('hub:refreshAll'),
  getBuild: (
    game: GameId,
    characterId: string
  ): Promise<{ state: SourceState; data: Build | null }> =>
    ipcRenderer.invoke('hub:getBuild', game, characterId),
  linkAccount: (
    game: GameId,
    uid: string
  ): Promise<{ state: SourceState; data: Showcase | null }> =>
    ipcRenderer.invoke('hub:linkAccount', game, uid),
  openExternal: (url: string): Promise<void> => ipcRenderer.invoke('hub:openExternal', url),
  clearCache: (): Promise<void> => ipcRenderer.invoke('hub:clearCache')
}

export type Hub = typeof hub

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI) // template leftover, removed with App.tsx rewrite
    contextBridge.exposeInMainWorld('hub', hub)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.hub = hub
  // @ts-ignore (define in dts)
  window.electron = electronAPI
}
