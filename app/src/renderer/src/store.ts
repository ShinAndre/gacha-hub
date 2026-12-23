import { useSyncExternalStore } from 'react'
import { setAddedGames } from '../../shared/added-games'
import { isDiskStuck } from '../../shared/disk'
import type { AddedGameId, GameId, SourceState } from '../../shared/types'
import type { Settings, SettingsPatch } from '../../main/settings'

export interface StoreState {
  sources: Record<string, SourceState>
  data: Record<string, unknown>
  settings: Settings | null
  /** theme shown while choosing, before it is saved */
  previewTheme: Settings['theme'] | null
  /** the last change of a setting did not reach the disk */
  saveFailed: boolean
  /** path of the settings file, once it could not be read a few times */
  unreadableSettings: string | null
  /** defaults are shown: another program holds the settings of the earlier version */
  oldSettingsInUse: boolean
  /** the code behind the page could not be loaded a few times */
  notLoaded: boolean
  /** only the code of the sources could not: the saved copies are there */
  sourcesNotLoaded: boolean
  /** a refresh is running, whoever asked for it */
  refreshing: boolean
  /** the last one asked for here could not start */
  refreshFailed: boolean
  /** "Clear cache" is at work */
  clearing: boolean
  /** how the last "Clear cache" went wrong */
  clearFailed: 'no' | 'partly' | 'stuck'
}

let state: StoreState = {
  sources: {},
  data: {},
  settings: null,
  previewTheme: null,
  saveFailed: false,
  unreadableSettings: null,
  oldSettingsInUse: false,
  notLoaded: false,
  sourcesNotLoaded: false,
  refreshing: false,
  refreshFailed: false,
  clearing: false,
  clearFailed: 'no'
}
const listeners = new Set<() => void>()

function set(next: StoreState): void {
  // before anyone draws: the lists of games and sources follow the settings
  if (next.settings && next.settings !== state.settings) setAddedGames(next.settings.games ?? [])
  state = next
  listeners.forEach((l) => l())
}

export function applySource(s: SourceState, data: unknown): void {
  set({
    ...state,
    sources: { ...state.sources, [s.providerId]: s },
    data: data === null ? state.data : { ...state.data, [s.providerId]: data }
  })
}

export function setSettingsState(settings: Settings): void {
  set({ ...state, settings })
}

export function getState(): StoreState {
  return state
}

export function subscribe(l: () => void): () => void {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

export function useStore(): StoreState {
  return useSyncExternalStore(subscribe, getState)
}

/** The settings file may be in use by another program for a while. */
const SETTINGS_RETRY = 2000
/** Failed attempts before the user is told. */
const SETTINGS_ATTEMPTS = 3

/** Wire the store to the preload API; returns an unsubscribe function. */
export function initStore(): () => void {
  const live = new Set<string>()
  let stopped = false
  const off = window.hub.onSource((s, data) => {
    live.add(s.providerId)
    applySource(s, data)
  })
  const offCleared = window.hub.onCleared(() => set({ ...state, sources: {}, data: {} }))
  /** A value main tells the changes of; what it is now, unless a change arrives first. */
  const follow = <T>(
    on: (cb: (value: T) => void) => () => void,
    get: () => Promise<T>,
    apply: (value: T) => void
  ): (() => void) => {
    let told = false
    const stop = on((value) => {
      told = true
      apply(value)
    })
    void get().then(
      (value) => {
        if (!stopped && !told) apply(value)
      },
      () => undefined // nothing was loaded: readSettings says so
    )
    return stop
  }
  const offNotLoaded = follow(
    window.hub.onSourcesNotLoaded,
    window.hub.getSourcesNotLoaded,
    (sourcesNotLoaded) => set({ ...state, sourcesNotLoaded })
  )
  const offRefreshing = follow(window.hub.onRefreshing, window.hub.getRefreshing, (refreshing) =>
    set({ ...state, refreshing })
  )
  // Replay what main already emitted before we subscribed. An event received meanwhile is never older than it.
  void window.hub.getSources().then(
    (snap) => {
      if (stopped) return
      for (const { state: st, data } of snap) if (!live.has(st.providerId)) applySource(st, data)
    },
    // main has emitted nothing yet when it cannot answer
    (e) => console.error('sources not read', e)
  )
  const readSettings = async (attempt = 1): Promise<void> => {
    if (stopped) return
    try {
      // asked before: settings that are freed in between are the real ones
      const oldSettingsInUse = await window.hub.getWaitingForOldSettings()
      if (oldSettingsInUse) setTimeout(() => void readSettings(), SETTINGS_RETRY)
      if (oldSettingsInUse && state.oldSettingsInUse) return
      const settings = await window.hub.getSettings()
      set({ ...state, settings, oldSettingsInUse, unreadableSettings: null, notLoaded: false })
    } catch (e) {
      setTimeout(() => void readSettings(attempt + 1), SETTINGS_RETRY)
      if (attempt === 1) console.error('settings not read', e)
      if (attempt !== SETTINGS_ATTEMPTS) return
      // Answers even when the file cannot be read: without an answer the trouble is not the file.
      const file = await window.hub.getSettingsFile().catch(() => null)
      if (!state.settings) set({ ...state, unreadableSettings: file, notLoaded: file === null })
    }
  }
  void readSettings()
  return () => {
    stopped = true
    off()
    offNotLoaded()
    offRefreshing()
    offCleared()
  }
}

/** False when it could not be saved: the settings stay as they were and the app says so. */
async function save(change: () => Promise<Settings>): Promise<boolean> {
  try {
    const settings = await change()
    set({ ...state, settings, saveFailed: false })
    return true
  } catch (e) {
    console.error('settings not saved', e)
    set({ ...state, saveFailed: true })
    return false
  }
}

/** Downloads everything again. Fails only when it cannot start. */
export async function updateAll(): Promise<void> {
  set({ ...state, refreshFailed: false })
  await window.hub.refreshAll().catch((e) => {
    console.error('update not started', e)
    set({ ...state, refreshFailed: true })
  })
}

export async function clearCache(): Promise<void> {
  set({ ...state, clearing: true, clearFailed: 'no' })
  const clearFailed = await window.hub.clearCache().then(
    () => 'no' as const,
    (e) => (isDiskStuck(e) ? 'stuck' : 'partly')
  )
  set({ ...state, clearing: false, clearFailed })
}

export function previewTheme(theme: Settings['theme'] | null): void {
  set({ ...state, previewTheme: theme })
}

export async function updateSettings(patch: SettingsPatch): Promise<boolean> {
  const saved = await save(() => window.hub.setSettings(patch))
  // Saved or not, the preview is over, unless another theme is being tried by now.
  if (patch.theme && state.previewTheme === patch.theme) previewTheme(null)
  return saved
}

export function saveOwned(game: GameId, characterId: string, owned: boolean): Promise<boolean> {
  return save(() => window.hub.setOwned(game, characterId, owned))
}

export function addGame(id: AddedGameId): Promise<boolean> {
  return save(() => window.hub.addGame(id))
}

export async function removeGame(id: AddedGameId): Promise<boolean> {
  if (!(await save(() => window.hub.removeGame(id)))) return false
  const others = <T>(of: Record<string, T>): Record<string, T> =>
    Object.fromEntries(Object.entries(of).filter(([key]) => !key.startsWith(`${id}.`)))
  set({ ...state, sources: others(state.sources), data: others(state.data) })
  return true
}

export function saveSource(providerId: string, on: boolean): Promise<boolean> {
  return save(() => window.hub.setSource(providerId, on))
}
