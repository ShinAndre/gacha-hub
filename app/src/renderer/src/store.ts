import { useSyncExternalStore } from 'react'
import type { SourceState } from '../../shared/types'
import type { Settings, SettingsPatch } from '../../main/settings'

export interface StoreState {
  sources: Record<string, SourceState>
  data: Record<string, unknown>
  settings: Settings | null
}

let state: StoreState = { sources: {}, data: {}, settings: null }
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

/** Wire the store to the preload API; returns an unsubscribe function. */
export function initStore(): () => void {
  const off = window.hub.onSource(applySource)
  // Replay what main already emitted before we subscribed (snapshot never overrides newer live events).
  void window.hub.getSources().then((snap) => {
    for (const { state: st, data } of snap) {
      const cur = state.sources[st.providerId]
      if (!cur || (cur.fetchedAt ?? '') <= (st.fetchedAt ?? '')) applySource(st, data)
    }
  })
  void window.hub.getSettings().then(setSettingsState)
  return off
}

export async function updateSettings(patch: SettingsPatch): Promise<void> {
  setSettingsState(await window.hub.setSettings(patch))
}
