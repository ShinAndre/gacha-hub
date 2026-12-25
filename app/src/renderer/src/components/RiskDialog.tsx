import { useEffect, useId, useRef, useState } from 'react'
import { termsOf, type CardGame } from '../../../shared/over-game'
import { GAMES } from '../../../shared/games'
import './overlay.css'

/** Tells the risk before the window goes over a game. Nothing opens unless it is accepted; Esc is a no. */
export function RiskDialog({
  game,
  onAccept,
  onCancel
}: {
  game: CardGame
  onAccept: (silent: boolean) => void
  onCancel: () => void
}): React.JSX.Element {
  const box = useRef<HTMLDialogElement>(null)
  const title = useId()
  const text = useId()
  const [silent, setSilent] = useState(false)
  useEffect(() => {
    const dialog = box.current
    dialog?.showModal()
    dialog?.querySelector('button')?.focus()
    return () => dialog?.close()
  }, [])
  const name = GAMES.find((g) => g.id === game)?.name
  return (
    <dialog
      ref={box}
      className="risk-dialog"
      aria-labelledby={title}
      aria-describedby={text}
      onCancel={(e) => {
        e.preventDefault()
        onCancel()
      }}
    >
      <h2 id={title}>Before you open it over {name}</h2>
      <div id={text}>
        <p>{termsOf(game)}</p>
        <p>
          We found no ban for windows that only show information, but nobody can promise there will
          never be one. This window does not look at the game, does not touch it and never clicks.
        </p>
      </div>
      <label>
        <input type="checkbox" checked={silent} onChange={(e) => setSilent(e.target.checked)} />
        Do not show this again for {name}
      </label>
      <div className="guide-switch">
        {/* the careful answer comes first, and has the focus */}
        <button type="button" className="shell-button" onClick={onCancel}>
          Cancel
        </button>
        <button type="button" className="shell-button primary" onClick={() => onAccept(silent)}>
          I understand, open it
        </button>
      </div>
    </dialog>
  )
}
