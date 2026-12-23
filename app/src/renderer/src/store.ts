import { useSyncExternalStore } from 'react'
import type { GameId, SourceState } from '../../shared/types'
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
  /** the code behind the page could not be loaded a few times */
  notLoaded: boolean
}

let state: StoreState = {
  sources: {},
  data: {},
  settings: null,
  previewTheme: null,
  saveFailed: false,
  unreadableSettings: null,
  notLoaded: false
}
const listeners = new Set<() => void>()

function set(next: StoreState): void {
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
      const settings = await window.hub.getSettings()
      set({ ...state, settings, unreadableSettings: null, notLoaded: false })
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

export function saveSource(providerId: string, on: boolean): Promise<boolean> {
  return save(() => window.hub.setSource(providerId, on))
}
