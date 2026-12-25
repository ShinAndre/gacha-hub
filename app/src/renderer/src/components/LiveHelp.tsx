import { useEffect, useMemo, useState } from 'react'
import type { Squad, StageIndex } from '../../../shared/guides'
import { isUseful, rankSquads, type FittedSquad } from '../../../shared/live-help'
import type { Character } from '../../../shared/types'
import { useSearch } from '../hooks'
import { updateSettings, useStore } from '../store'
import { Picture } from './Picture'
import './overlay.css'

/** Twelve and a borrowed one. */
const TEAM = 13
const SHOWN = 3
const FOUND = 8

const parts = (n: number, what: string): string => `${n} ${what}`

function fitOf(f: FittedSquad): string {
  if (f.missing + f.swaps === 0) return 'You have everybody'
  return [
    f.swaps > 0 && parts(f.swaps, 'replaced by the same class'),
    f.missing > 0 && parts(f.missing, 'missing')
  ]
    .filter(Boolean)
    .join(', ')
}

/** Who of the team plays, so that two squads of the same author can be told apart. */
function namesOf(f: FittedSquad): string {
  const names = [...new Set([...f.cast.values()].flatMap((p) => p.character?.name ?? []))]
  return names.length > 6
    ? `${names.slice(0, 6).join(', ')} and ${names.length - 6} more`
    : names.join(', ')
}

/** Picks the operators in use and opens the window over the game. Only on a computer. */
export function LiveHelp({
  stageId,
  squads,
  index,
  characters
}: {
  stageId: string
  /** null while they are on the way */
  squads: Squad[] | null
  index: StageIndex
  characters: Character[]
}): React.JSX.Element {
  const { settings } = useStore()
  const saved = settings?.akTeam
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const [failed, setFailed] = useState(false)
  const [chosen, setChosen] = useState<number | null>(null)
  useEffect(() => {
    const api = window.overlay
    if (!api) return
    api.isOpen().then(setOpen, (e) => console.error('overlay not asked', e))
    const offs = [api.onOpened(() => setOpen(true)), api.onClosed(() => setOpen(false))]
    return () => offs.forEach((off) => off())
  }, [])

  const found = useSearch(characters, text)
  const { team, ranked } = useMemo(() => {
    const byId = new Map(characters.map((c) => [c.id, c]))
    const team = (saved ?? []).flatMap((id) => byId.get(id) ?? [])
    const ranked = rankSquads(squads ?? [], team, (w) => byId.get(index.units[w]?.id ?? ''))
    return { team, ranked: ranked.filter(isUseful).slice(0, SHOWN) }
  }, [characters, saved, squads, index])
  const pick = ranked.find((f) => f.squad.id === chosen) ?? ranked[0]

  const change = (ids: string[]): void => void updateSettings({ akTeam: ids })
  const ids = team.map((c) => c.id)
  const start = (): void => {
    setFailed(false)
    window.overlay?.open({ stageId, squadId: pick?.squad.id ?? null }).then(
      () => setOpen(true),
      (e) => {
        console.error('overlay not opened', e)
        setFailed(true)
      }
    )
  }

  return (
    <section className="guide-card live-help">
      <h3>Live help over the game</h3>
      <p>
        A small window over Arknights tells the next step while you play by hand. It recognises the
        stage, your operators in any outfit, who is on the field and who you can pay for, and its
        advice changes with what you do. Clicks go through it.
      </p>
      <label className="setting-switch">
        <input
          type="checkbox"
          checked={settings?.akLive !== false}
          onChange={(e) => void updateSettings({ akLive: e.target.checked })}
        />{' '}
        Opens by itself with Arknights, while Gacha Hub is open
      </label>
      <p className="guide-dim">
        It never touches the game, but the terms of Yostar forbid unauthorised programs that
        interfere with it and do not mention windows like this one: using it is at your own risk.
      </p>
      <h4>
        Operators you used last ({team.length} of {TEAM})
      </h4>
      <ul className="live-team">
        {team.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              className="shell-button"
              aria-label={`Remove ${c.name}`}
              onClick={() => change(ids.filter((id) => id !== c.id))}
            >
              <Picture url={c.icon} shape="face" loading="lazy" />
              {c.name} <span aria-hidden="true">×</span>
            </button>
          </li>
        ))}
      </ul>
      {team.length < TEAM && (
        <div className="search">
          <input
            type="search"
            value={text}
            placeholder="Add an operator"
            aria-label="Add an operator"
            onChange={(e) => setText(e.target.value)}
          />
        </div>
      )}
      {text.trim() && team.length < TEAM && (
        <ul className="live-team">
          {found
            .filter((c) => !ids.includes(c.id))
            .slice(0, FOUND)
            .map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  className="shell-button"
                  aria-label={`Add ${c.name}`}
                  onClick={() => {
                    change([...ids, c.id])
                    setText('')
                  }}
                >
                  <Picture url={c.icon} shape="face" loading="lazy" />
                  {c.name}
                </button>
              </li>
            ))}
        </ul>
      )}
      {!squads && <p className="loading">Loading…</p>}
      {squads && team.length > 0 && ranked.length === 0 && (
        <p>No shared squad suits these operators. The window shows general advice for the stage.</p>
      )}
      {team.length > 0 && ranked.length > 0 && (
        <fieldset className="live-squads">
          <legend>Squad to follow</legend>
          {ranked.map((f) => (
            <label key={f.squad.id}>
              <input
                type="radio"
                name="live-squad"
                checked={f === pick}
                onChange={() => setChosen(f.squad.id)}
              />
              <span>
                By {f.squad.author}, {f.squad.likes.toLocaleString('en-GB')} liked it
                <small className="guide-dim">
                  {namesOf(f)}. {fitOf(f)}.
                </small>
              </span>
            </label>
          ))}
        </fieldset>
      )}
      <div className="guide-switch">
        <button type="button" className="shell-button primary" onClick={start}>
          {open ? 'Open again for this stage' : 'Open for this stage'}
        </button>
        {open && (
          <button
            type="button"
            className="shell-button"
            onClick={() => void window.overlay?.close()}
          >
            Close it
          </button>
        )}
      </div>
      {failed && <p role="alert">The window could not be opened. Try again.</p>}
      <p className="guide-dim">
        To follow a squad of your choice, pick it and open the window from here. Keys while it is on
        the screen: F7 next step, F6 step back, F8 hide or show, F9 move to another side or display,
        F10 the video guide of the stage beside the game.
      </p>
    </section>
  )
}
