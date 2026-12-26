import { useEffect, useMemo, useState } from 'react'
import { MOST_CARDS, termsOf, type CardGame } from '../../../shared/over-game'
import type { Character } from '../../../shared/types'
import { updateSettings, useStore } from '../store'
import { RiskDialog } from './RiskDialog'
import { TeamPicker } from './TeamPicker'

interface Cards {
  open: boolean
  failed: boolean
  /** saves who is in the window, which follows at once when it is open */
  save: (ids: string[], show?: boolean) => void
  /** the warning, while it waits for an answer */
  warning: React.JSX.Element | null
}

function useCards(game: CardGame): Cards {
  const [open, setOpen] = useState(false)
  const [failed, setFailed] = useState(false)
  /** who is going to be shown, once the risk is accepted */
  const [asked, setAsked] = useState<string[] | null>(null)
  const accepted = useStore().settings?.overlayAccepted ?? []
  useEffect(() => {
    const api = window.overlay
    if (!api) return
    api.isOpen().then(
      (what) => setOpen(what === game),
      (e) => console.error('overlay not asked', e)
    )
    const offs = [
      api.onOpened((what) => setOpen(what === game)),
      api.onClosed(() => setOpen(false))
    ]
    return () => offs.forEach((off) => off())
  }, [game])
  const apply = async (ids: string[], show: boolean, silent = false): Promise<void> => {
    setFailed(false)
    const patch = {
      overlayTeam: { [game]: ids },
      ...(silent && { overlayAccepted: [...accepted, game] })
    }
    // the app says by itself when a change is not saved
    if (!(await updateSettings(patch)) || !show) return
    await window.overlay?.cards(game).catch((e) => {
      console.error('overlay not opened', e)
      setFailed(true)
    })
  }
  return {
    open,
    failed,
    save: (ids, show = open) => {
      if (show && !open && !accepted.includes(game)) setAsked(ids)
      else void apply(ids, show)
    },
    warning: asked && (
      <RiskDialog
        game={game}
        onCancel={() => setAsked(null)}
        onAccept={(silent) => {
          setAsked(null)
          void apply(asked, true, silent)
        }}
      />
    )
  }
}

const NOT_OPENED = 'The window could not be opened. Try again.'

/** Picks who is in the window over the game and opens it. Only on a computer. */
export function CardsHelp({
  game,
  characters
}: {
  game: CardGame
  characters: Character[]
}): React.JSX.Element {
  const saved = useStore().settings?.overlayTeam?.[game]
  const { open, failed, save, warning } = useCards(game)
  const team = useMemo(
    () => (saved ?? []).flatMap((id) => characters.find((c) => c.id === id) ?? []),
    [saved, characters]
  )
  const what = game === 'lc' ? 'an Identity' : 'a Combatant'
  return (
    <section className="guide-card live-help">
      <h2>Over the game</h2>
      <p>
        A small window over the game with the build, the team and the resources of the characters
        you pick here. Play in a window or borderless. Clicks go through it: it does not look at the
        game, does not touch it and does nothing by itself.
      </p>
      <p className="guide-dim">{termsOf(game)}</p>
      <h3>
        In the window ({team.length} of {MOST_CARDS})
      </h3>
      <TeamPicker
        characters={characters}
        team={team}
        most={MOST_CARDS}
        what={what}
        onChange={(ids) => save(ids)}
      />
      <div className="guide-switch">
        {!open && team.length > 0 && (
          <button
            type="button"
            className="shell-button primary"
            onClick={() =>
              save(
                team.map((c) => c.id),
                true
              )
            }
          >
            Open the window
          </button>
        )}
        {open && (
          <button
            type="button"
            className="shell-button"
            onClick={() => void window.overlay?.close()}
          >
            Close the window
          </button>
        )}
      </div>
      {!open && team.length === 0 && <p>Add {what} to open the window.</p>}
      {warning}
      {failed && <p role="alert">{NOT_OPENED}</p>}
      <p className="guide-dim">
        Keys while it is open: F7 next character, F6 the one before, F10 next page, F8 hide or show,
        F9 move to another side or display.
      </p>
    </section>
  )
}

/** In the page of a character: puts it first in the window and shows it. */
export function ShowOverGame({
  game,
  character
}: {
  game: CardGame
  character: Character
}): React.JSX.Element {
  const saved = useStore().settings?.overlayTeam?.[game] ?? []
  const { failed, save, warning } = useCards(game)
  return (
    <>
      <button
        type="button"
        className="shell-button show-over"
        onClick={() =>
          save(
            [character.id, ...saved.filter((id) => id !== character.id)].slice(0, MOST_CARDS),
            true
          )
        }
      >
        Show over the game
      </button>
      {warning}
      {failed && <span role="alert">{NOT_OPENED}</span>}
    </>
  )
}
