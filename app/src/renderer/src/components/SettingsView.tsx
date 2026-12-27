import { useState } from 'react'
import { GAMES } from '../../../shared/games'
import { themeOfGame } from '../../../shared/game-themes'
import { KNOWN_SOURCES } from '../../../shared/sources'
import type { GameId, SourceState } from '../../../shared/types'
import type { Settings } from '../../../main/settings'
import { useLastUpdate } from '../hooks'
import { updateAll, useStore } from '../store'
import { CacheSettings } from './CacheSettings'
import { GameSettings } from './GameSettings'
import { VOICE_CREDITS } from './introTitles'
import { MusicSettings } from './MusicSettings'
import { ShareSettings } from './ShareSettings'
import { SourceBadge } from './SourceBadge'
import { ThemePicker } from './ThemePicker'
import { updatedWhen } from './when'

const KIND_NAMES: Partial<Record<SourceState['kind'], string>> = {
  characters: 'characters',
  tier: 'tier list',
  codes: 'codes',
  banners: 'banners'
}

export function SettingsView({
  game,
  settings,
  theme,
  sources,
  onUpdate,
  onSource,
  onGame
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
  /** leaves the settings for a game */
  onGame: (game: GameId) => void
}): React.JSX.Element {
  const [hint, setHint] = useState(false)
  const { refreshing, refreshFailed } = useStore()
  const { at } = useLastUpdate()
  const known = KNOWN_SOURCES[game] ?? []
  const rows = [
    ...known.map((k) => ({
      id: k.id,
      // one site may be several sources of a game: what each one gives tells them apart
      label:
        known.filter((o) => o.label === k.label).length > 1
          ? `${k.label} (${KIND_NAMES[k.kind] ?? k.kind})`
          : k.label,
      state: sources.find((s) => s.providerId === k.id) ?? null
    })),
    ...sources
      .filter((s) => !known.some((k) => k.id === s.providerId))
      .map((s) => ({ id: s.providerId, label: s.label, state: s as SourceState | null }))
  ]
  const toggle = async (id: string, on: boolean): Promise<void> => {
    if (!(await onSource(id, on))) return
    setHint(on)
    if (on) void updateAll()
  }
  return (
    <section className="settings">
      <h2>Settings</h2>
      <h3 id="theme-heading">Theme</h3>
      <label className="setting-switch">
        <input
          type="checkbox"
          checked={settings.followGame}
          onChange={(e) => void onUpdate({ followGame: e.target.checked })}
        />{' '}
        Follow the game: each one opens in its own animated theme
      </label>
      <label className="setting-switch">
        <input
          type="checkbox"
          checked={settings.light}
          onChange={(e) => void onUpdate({ light: e.target.checked })}
        />{' '}
        Light version of the animated themes
      </label>
      <p className="setting-note">
        {!settings.followGame
          ? 'Every game opens in the theme picked here.'
          : themeOfGame(game)
            ? 'Pick a theme to use it for every game instead.'
            : 'The games you added have no theme of their own: they open in the one picked here.'}
      </p>
      <ThemePicker
        shown={theme}
        light={settings.light}
        onSave={(t) =>
          void onUpdate({
            theme: t,
            ...(settings.followGame && themeOfGame(game) ? { followGame: false } : {})
          })
        }
      />
      <h3>Animations</h3>
      <label className="setting-switch">
        <input
          type="checkbox"
          checked={settings.motion}
          onChange={(e) => void onUpdate({ motion: e.target.checked })}
        />{' '}
        Movement in the animated themes
      </label>
      <label className="setting-switch">
        Effect of the animated themes when the page changes{' '}
        <select
          value={settings.pageEffect}
          disabled={!settings.motion}
          onChange={(e) => void onUpdate({ pageEffect: e.target.value as Settings['pageEffect'] })}
        >
          <option value="always">On every page</option>
          <option value="game">Only when I change game</option>
          <option value="never">Never</option>
        </select>
      </label>
      <label className="setting-switch">
        <input
          type="checkbox"
          checked={settings.pageFade}
          onChange={(e) => void onUpdate({ pageFade: e.target.checked })}
        />{' '}
        Fade from one page to the next
      </label>
      <label className="setting-switch">
        <input
          type="checkbox"
          checked={settings.listMotion}
          onChange={(e) => void onUpdate({ listMotion: e.target.checked })}
        />{' '}
        Cards and lists that come in one after the other
      </label>
      <label className="setting-switch">
        <input
          type="checkbox"
          checked={settings.intro}
          onChange={(e) => void onUpdate({ intro: e.target.checked })}
        />{' '}
        Animation when Gacha Hub starts
      </label>
      <label className="setting-switch">
        <input
          type="checkbox"
          checked={settings.introVoice}
          disabled={!settings.intro}
          onChange={(e) => void onUpdate({ introVoice: e.target.checked })}
        />{' '}
        Voice in the animation
      </label>
      <p className="setting-note">
        Synthetic voices, not those of the actors:{' '}
        <span lang="ja">{VOICE_CREDITS.map((v) => `VOICEVOX:${v}`).join(', ')}</span>
      </p>
      <GameSettings games={settings.games} onOpen={onGame} />
      <h3>Updates</h3>
      <p>
        All games are updated when Gacha Hub starts and every few hours while it stays open.
        {at && ` Last update ${updatedWhen(at)}.`}
      </p>
      <button
        type="button"
        className="shell-button"
        disabled={refreshing}
        onClick={() => void updateAll()}
      >
        {refreshing ? 'Updating…' : 'Update all'}
      </button>
      {refreshFailed && (
        <p className="form-error" role="alert">
          The update could not start. Try again shortly.
        </p>
      )}
      <h3>Sources for {GAMES.find((g) => g.id === game)?.name}</h3>
      {hint && <p className="source-hint">Source switched on: it is being downloaded.</p>}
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
              {on ? (
                r.state ? (
                  <SourceBadge source={r.state} />
                ) : (
                  <span>not downloaded yet</span>
                )
              ) : (
                <span>disabled</span>
              )}
            </li>
          )
        })}
      </ul>
      <MusicSettings game={game} music={settings.music} />
      <ShareSettings />
      <CacheSettings />
    </section>
  )
}
