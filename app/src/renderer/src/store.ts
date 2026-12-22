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
}

let state: StoreState = { sources: {}, data: {}, settings: null, previewTheme: null, saveFailed: false }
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

/** Wire the store to the preload API; returns an unsubscribe function. */
export function initStore(): () => void {
  const live = new Set<string>()
  let stopped = false
  const off = window.hub.onSource((s, data) => {
    live.add(s.providerId)
    applySource(s, data)
  })
  // Replay what main already emitted before we subscribed. An event received meanwhile is never older than it.
  void window.hub.getSources().then((snap) => {
    if (stopped) return
    for (const { state: st, data } of snap) if (!live.has(st.providerId)) applySource(st, data)
  })
  const readSettings = async (failed = false): Promise<void> => {
    if (stopped) return
    try {
      setSettingsState(await window.hub.getSettings())
      // the refresh at startup could not read them either
      if (failed) await window.hub.refreshAll()
    } catch (e) {
      console.error('settings not read', e)
      if (!state.settings) setTimeout(() => void readSettings(true), SETTINGS_RETRY)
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
