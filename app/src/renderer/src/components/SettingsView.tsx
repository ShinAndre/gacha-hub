import { useState } from 'react'
import { DISK_STUCK } from '../../../shared/disk'
import { GAMES } from '../../../shared/games'
import { KNOWN_SOURCES } from '../../../shared/sources'
import type { GameId, SourceState } from '../../../shared/types'
import type { Settings } from '../../../main/settings'
import { MusicSettings } from './MusicSettings'
import { SourceBadge } from './SourceBadge'
import { ThemePicker } from './ThemePicker'

export function SettingsView({
  game,
  settings,
  theme,
  sources,
  onUpdate,
  onSource
}: {
  game: GameId
  settings: Settings
  /** theme on screen, maybe not saved yet */
  theme: Settings['theme']
  sources: SourceState[]
  /** resolves to false when the change could not be saved */
  onUpdate: (patch: Partial<Settings>) => Promise<boolean>
  /** switches one source, same result */
  onSource: (providerId: string, on: boolean) => Promise<boolean>
}): React.JSX.Element {
  const [hint, setHint] = useState(false)
  const [clearFailed, setClearFailed] = useState<'no' | 'partly' | 'stuck'>('no')
  const [clearing, setClearing] = useState(false)
  const known = KNOWN_SOURCES[game] ?? []
  const rows = [
    ...known.map((k) => ({ id: k.id, label: k.label, state: sources.find((s) => s.providerId === k.id) ?? null })),
    ...sources
      .filter((s) => !known.some((k) => k.id === s.providerId))
      .map((s) => ({ id: s.providerId, label: s.label, state: s as SourceState | null }))
  ]
  const toggle = async (id: string, on: boolean): Promise<void> => {
    if (!(await onSource(id, on))) return
    setHint(on)
    if (on) void window.hub.refreshAll()
  }
  const clear = async (): Promise<void> => {
    if (!window.confirm('Clear the cache? Data and images will be downloaded again.')) return
    setClearFailed('no')
    setClearing(true)
    await window.hub.clearCache().catch((e) => setClearFailed(String(e).includes(DISK_STUCK) ? 'stuck' : 'partly'))
    setClearing(false)
  }
  return (
    <section className="settings">
      <h2>Settings</h2>
      <h3 id="theme-heading">Theme</h3>
      <ThemePicker shown={theme} onSave={(t) => void onUpdate({ theme: t })} />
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
      <MusicSettings game={game} music={settings.music} />
      <h3>Cache</h3>
      <button type="button" className="shell-button" disabled={clearing} onClick={() => void clear()}>
        {clearing ? 'Clearing…' : 'Clear cache'}
      </button>
      {clearFailed !== 'no' && (
        <p className="form-error" role="alert">
          The cache could not be cleared completely.
          {clearFailed === 'stuck' && ' The disk is not answering: close Gacha Hub, open it again and retry.'}
        </p>
      )}
    </section>
  )
}
