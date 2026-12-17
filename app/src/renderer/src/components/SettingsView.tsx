import { useState } from 'react'
import { GAMES } from '../../../shared/games'
import { KNOWN_SOURCES } from '../../../shared/sources'
import type { GameId, SourceState } from '../../../shared/types'
import type { Settings } from '../../../main/settings'
import { THEMES } from '../themes'
import { SourceBadge } from './SourceBadge'

export function SettingsView({
  game,
  settings,
  sources,
  onUpdate
}: {
  game: GameId
  settings: Settings
  sources: SourceState[]
  onUpdate: (patch: Partial<Settings>) => void | Promise<void>
}): React.JSX.Element {
  const [hint, setHint] = useState(false)
  const known = KNOWN_SOURCES[game] ?? []
  const rows = [
    ...known.map((k) => ({ id: k.id, label: k.label, state: sources.find((s) => s.providerId === k.id) ?? null })),
    ...sources
      .filter((s) => !known.some((k) => k.id === s.providerId))
      .map((s) => ({ id: s.providerId, label: s.label, state: s as SourceState | null }))
  ]
  const toggle = async (id: string, on: boolean): Promise<void> => {
    const cur = settings.disabledProviders
    await onUpdate({ disabledProviders: on ? cur.filter((x) => x !== id) : [...new Set([...cur, id])] })
    setHint(on)
    if (on) void window.hub.refreshAll()
  }
  const clear = async (): Promise<void> => {
    if (window.confirm('Svuotare la cache? Dati e immagini verranno scaricati di nuovo.')) await window.hub.clearCache()
  }
  return (
    <section className="settings">
      <h2>Impostazioni</h2>
      <h3>Tema</h3>
      <div className="theme-picker">
        {(Object.keys(THEMES) as Settings['theme'][]).map((t) => (
          <button key={t} type="button" aria-pressed={settings.theme === t} onClick={() => onUpdate({ theme: t })}>
            {THEMES[t].label}
          </button>
        ))}
      </div>
      <h3>Fonti, {GAMES.find((g) => g.id === game)?.name}</h3>
      {hint && <p className="source-hint">Fonte riattivata: si applica al prossimo aggiornamento.</p>}
      {rows.length === 0 && <p>Nessuna fonte per questo gioco.</p>}
      <ul className="source-list">
        {rows.map((r) => {
          const on = !settings.disabledProviders.includes(r.id)
          return (
            <li key={r.id}>
              <label>
                <input
                  type="checkbox"
                  checked={on}
                  aria-label={`Attiva ${r.label}`}
                  onChange={(e) => void toggle(r.id, e.target.checked)}
                />{' '}
                {r.label}
              </label>{' '}
              {on ? r.state ? <SourceBadge source={r.state} /> : <span>non ancora scaricata</span> : <span>disattivata</span>}
            </li>
          )
        })}
      </ul>
      <h3>Cache</h3>
      <button type="button" onClick={() => void clear()}>
        Svuota cache
      </button>
    </section>
  )
}
