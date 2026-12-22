import { useState } from 'react'
import { GAMES } from '../../../shared/games'
import { KNOWN_SOURCES } from '../../../shared/sources'
import type { GameId, SourceState } from '../../../shared/types'
import type { Settings } from '../../../main/settings'
import { THEMES } from '../themes'
import { MusicSettings } from './MusicSettings'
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
    if (window.confirm('Clear the cache? Data and images will be downloaded again.')) await window.hub.clearCache()
  }
  return (
    <section className="settings">
      <h2>Settings</h2>
      <h3 id="theme-heading">Theme</h3>
      <div className="theme-picker" role="radiogroup" aria-labelledby="theme-heading">
        {(Object.keys(THEMES) as Settings['theme'][]).map((t) => (
          <label key={t} className="theme-option">
            <span className="theme-swatch" data-theme={t} aria-hidden="true">
              <span className="theme-swatch-side" />
              <span className="theme-swatch-text">Aa</span>
            </span>
            <input
              type="radio"
              name="theme"
              value={t}
              checked={settings.theme === t}
              onChange={() => void onUpdate({ theme: t })}
            />
            {THEMES[t].label}
          </label>
        ))}
      </div>
      <h3>Sources for {GAMES.find((g) => g.id === game)?.name}</h3>
      {hint && <p className="source-hint">Source re-enabled: it applies at the next update.</p>}
      {rows.length === 0 && <p>No sources for this game.</p>}
      <ul className="source-list">
        {rows.map((r) => {
          const on = !settings.disabledProviders.includes(r.id)
          return (
            <li key={r.id}>
              <label>
                <input
                  type="checkbox"
                  checked={on}
                  aria-label={`Enable ${r.label}`}
                  onChange={(e) => void toggle(r.id, e.target.checked)}
                />{' '}
                {r.label}
              </label>{' '}
              {on ? r.state ? <SourceBadge source={r.state} /> : <span>not downloaded yet</span> : <span>disabled</span>}
            </li>
          )
        })}
      </ul>
      <MusicSettings dir={settings.music.dir} />
      <h3>Cache</h3>
      <button type="button" className="shell-button" onClick={() => void clear()}>
        Clear cache
      </button>
    </section>
  )
}
