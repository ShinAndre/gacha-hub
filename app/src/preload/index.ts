import { contextBridge, ipcRenderer } from 'electron'
import type { BuildCount, CatalogueGame, GamePreview } from '../shared/added-games'
import type { AddedGameId, Build, GameId, Showcase, SourceState } from '../shared/types'
import type { AnyBench } from '../shared/bench'
import type { Costs } from '../shared/costs'
import type { Squad, SquadStep, StageDetail } from '../shared/guides'
import type { StageVideo } from '../shared/stage-videos'
import type { CardGame } from '../shared/over-game'
import type { LocalTrack, VideoAnswer } from '../shared/music'
import type { Face } from '../shared/read-cards'
import type { Grey } from '../shared/read-numbers'
import type { OverlayChoice } from '../main/overlay'
import type { Settings, SettingsPatch } from '../main/settings'

const hub = {
  getSettings: (): Promise<Settings> => ipcRenderer.invoke('hub:getSettings'),
  getSettingsFile: (): Promise<string> => ipcRenderer.invoke('hub:getSettingsFile'),
  /** getSettings gives defaults for now: another program holds the settings of the earlier version */
  getWaitingForOldSettings: (): Promise<boolean> =>
    ipcRenderer.invoke('hub:getWaitingForOldSettings'),
  setSettings: (patch: SettingsPatch): Promise<Settings> =>
    ipcRenderer.invoke('hub:setSettings', patch),
  setOwned: (game: GameId, characterId: string, owned: boolean): Promise<Settings> =>
    ipcRenderer.invoke('hub:setOwned', game, characterId, owned),
  setSource: (providerId: string, on: boolean): Promise<Settings> =>
    ipcRenderer.invoke('hub:setSource', providerId, on),
  onSource: (cb: (s: SourceState, data: unknown) => void): (() => void) => {
    const listener = (_e: unknown, s: SourceState, data: unknown): void => cb(s, data)
    ipcRenderer.on('hub:source', listener)
    return () => {
      ipcRenderer.removeListener('hub:source', listener)
    }
  },
  getSources: (): Promise<{ state: SourceState; data: unknown }[]> =>
    ipcRenderer.invoke('hub:getSources'),
  /** the code of the sources cannot be loaded, or can again; the saved copies are shown meanwhile */
  onSourcesNotLoaded: (cb: (notLoaded: boolean) => void): (() => void) => {
    const listener = (_e: unknown, notLoaded: boolean): void => cb(notLoaded)
    ipcRenderer.on('hub:sourcesNotLoaded', listener)
    return () => {
      ipcRenderer.removeListener('hub:sourcesNotLoaded', listener)
    }
  },
  getSourcesNotLoaded: (): Promise<boolean> => ipcRenderer.invoke('hub:getSourcesNotLoaded'),
  onRefreshing: (cb: (refreshing: boolean) => void): (() => void) => {
    const listener = (_e: unknown, refreshing: boolean): void => cb(refreshing)
    ipcRenderer.on('hub:refreshing', listener)
    return () => {
      ipcRenderer.removeListener('hub:refreshing', listener)
    }
  },
  /** The cache has been cleared: what was shown until now is gone. */
  onCleared: (cb: () => void): (() => void) => {
    const listener = (): void => cb()
    ipcRenderer.on('hub:cleared', listener)
    return () => {
      ipcRenderer.removeListener('hub:cleared', listener)
    }
  },
  getRefreshing: (): Promise<boolean> => ipcRenderer.invoke('hub:getRefreshing'),
  onImages: (cb: (p: { done: number; total: number } | null) => void): (() => void) => {
    const listener = (_e: unknown, p: { done: number; total: number } | null): void => cb(p)
    ipcRenderer.on('hub:images', listener)
    return () => {
      ipcRenderer.removeListener('hub:images', listener)
    }
  },
  getImageProgress: (): Promise<{ done: number; total: number } | null> =>
    ipcRenderer.invoke('hub:getImageProgress'),
  /** saves settings and owned characters in a file for another device; false when cancelled */
  exportData: (): Promise<boolean> => ipcRenderer.invoke('hub:exportData'),
  /** reads such a file; null when cancelled */
  importData: (): Promise<Settings | null> => ipcRenderer.invoke('hub:importData'),
  refreshAll: (): Promise<void> => ipcRenderer.invoke('hub:refreshAll'),
  /** games that can be added */
  getCatalogue: (): Promise<CatalogueGame[]> => ipcRenderer.invoke('hub:getCatalogue'),
  /** what the sources have about one of them; null when they have no characters */
  previewGame: (id: AddedGameId): Promise<GamePreview | null> =>
    ipcRenderer.invoke('hub:previewGame', id),
  /** builds in the next pages of that game; null when another one was looked at since */
  countBuilds: (id: AddedGameId, from: number): Promise<BuildCount | null> =>
    ipcRenderer.invoke('hub:countBuilds', id, from),
  addGame: (id: AddedGameId): Promise<Settings> => ipcRenderer.invoke('hub:addGame', id),
  removeGame: (id: AddedGameId): Promise<Settings> => ipcRenderer.invoke('hub:removeGame', id),
  /** the copy on disk, if any, to show while getBuild asks the source */
  getSavedBuild: (
    game: GameId,
    characterId: string
  ): Promise<{ state: SourceState; data: Build | null } | null> =>
    ipcRenderer.invoke('hub:getSavedBuild', game, characterId),
  getBuild: (
    game: GameId,
    characterId: string
  ): Promise<{ state: SourceState; data: Build | null }> =>
    ipcRenderer.invoke('hub:getBuild', game, characterId),
  /** what it takes to max a character */
  getCosts: (
    game: GameId,
    characterId: string
  ): Promise<{ state: SourceState; data: Costs | null }> =>
    ipcRenderer.invoke('hub:getCosts', game, characterId),
  /** what the builds of a character are tested with */
  getBench: (
    game: GameId,
    characterId: string
  ): Promise<{ state: SourceState; data: AnyBench | null }> =>
    ipcRenderer.invoke('hub:getBench', game, characterId),
  /** map and enemies of an Arknights stage */
  getStage: (stageId: string): Promise<{ state: SourceState; data: StageDetail | null }> =>
    ipcRenderer.invoke('hub:getStage', stageId),
  /** squads of players for a stage, the most trusted first */
  getSquads: (stageId: string): Promise<{ state: SourceState; data: Squad[] | null }> =>
    ipcRenderer.invoke('hub:getSquads', stageId),
  getSquadSteps: (squadId: number): Promise<{ state: SourceState; data: SquadStep[] | null }> =>
    ipcRenderer.invoke('hub:getSquadSteps', squadId),
  /** video guides of well known players for a stage */
  getStageVideos: (stageId: string): Promise<{ state: SourceState; data: StageVideo[] | null }> =>
    ipcRenderer.invoke('hub:getStageVideos', stageId),
  /** second of the video where the stage starts, null when it is not known */
  getVideoStart: (videoId: string, stageId: string): Promise<number | null> =>
    ipcRenderer.invoke('hub:getVideoStart', videoId, stageId),
  linkAccount: (
    game: GameId,
    uid: string
  ): Promise<{ state: SourceState; data: Showcase | null }> =>
    ipcRenderer.invoke('hub:linkAccount', game, uid),
  openExternal: (url: string): Promise<void> => ipcRenderer.invoke('hub:openExternal', url),
  getCacheDir: (): Promise<string> => ipcRenderer.invoke('hub:getCacheDir'),
  openCacheDir: (): Promise<void> => ipcRenderer.invoke('hub:openCacheDir'),
  clearCache: (): Promise<void> => ipcRenderer.invoke('hub:clearCache'),
  listTracks: (game: GameId): Promise<LocalTrack[]> => ipcRenderer.invoke('hub:listTracks', game),
  /** uploader and kind of a YouTube video */
  checkVideo: (id: string): Promise<VideoAnswer> => ipcRenderer.invoke('hub:checkVideo', id),
  getMusicDir: (): Promise<string> => ipcRenderer.invoke('hub:getMusicDir'),
  /** native folder dialog; resolves to the settings, unchanged when cancelled */
  chooseMusicDir: (): Promise<Settings> => ipcRenderer.invoke('hub:chooseMusicDir'),
  /** creates the missing game subfolders and shows the folder in Explorer */
  openMusicDir: (): Promise<void> => ipcRenderer.invoke('hub:openMusicDir')
}

export type Hub = typeof hub

const on = (channel: string, cb: (value: string) => void): (() => void) => {
  const listener = (_e: unknown, value: string): void => cb(value)
  ipcRenderer.on(channel, listener)
  return () => {
    ipcRenderer.removeListener(channel, listener)
  }
}
/** The window over the game. Not there on a phone. */
const overlay = {
  open: (choice: OverlayChoice): Promise<void> => ipcRenderer.invoke('overlay:open', choice),
  close: (): Promise<void> => ipcRenderer.invoke('overlay:close'),
  /** The cards of the characters picked for a game; an open window shows them again from the first. */
  cards: (game: CardGame): Promise<void> => ipcRenderer.invoke('overlay:cards', game),
  /** the game of the open window, or "" */
  isOpen: (): Promise<string> => ipcRenderer.invoke('overlay:isOpen'),
  onOpened: (cb: (game: string) => void): (() => void) => on('overlay:opened', cb),
  onClosed: (cb: () => void): (() => void) => on('overlay:closed', cb),
  /** ids of the windows that may be the game */
  findGame: (): Promise<string[]> => ipcRenderer.invoke('overlay:findGame'),
  /** Shows the window, or hides it while there is nothing to say. */
  show: (yes: boolean): Promise<void> => ipcRenderer.invoke('overlay:show', yes),
  faces: (): Promise<Face[]> => ipcRenderer.invoke('overlay:faces'),
  readText: (picture: Grey): Promise<string> => ipcRenderer.invoke('overlay:readText', picture),
  /** Opens the video guides of a stage beside the game, or closes them when they are open. */
  guide: (stageId: string): Promise<void> => ipcRenderer.invoke('overlay:guide', stageId),
  /** the window of the video guides opens ("open") or closes ("") */
  onGuide: (cb: (state: string) => void): (() => void) => on('overlay:guide', cb),
  onKey: (cb: (key: string) => void): (() => void) => on('overlay:key', cb),
  /** keys another program already uses */
  onTaken: (cb: (keys: string) => void): (() => void) => on('overlay:taken', cb)
}
export type OverlayApi = typeof overlay

contextBridge.exposeInMainWorld('hub', hub)
contextBridge.exposeInMainWorld('overlay', overlay)
