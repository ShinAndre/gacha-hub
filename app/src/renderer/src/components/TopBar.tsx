import type { GameId } from '../../../shared/types'
import { GAMES } from '../../../shared/games'
import { GameIcon } from './GameIcon'

/** Above the page of a phone: opens the menu, and says which game is on screen. */
export function TopBar({
  game,
  title,
  open,
  onToggle
}: {
  game: GameId
  /** of a page that is not about the game */
  title?: string
  open: boolean
  onToggle: () => void
}): React.JSX.Element {
  const name = GAMES.find((g) => g.id === game)!.name
  return (
    <header className="top-bar">
      <button
        type="button"
        aria-label={open ? 'Close the menu' : 'Menu'}
        aria-expanded={open}
        onClick={onToggle}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path
            d={open ? 'M6 6l12 12M18 6L6 18' : 'M4 7h16M4 12h16M4 17h16'}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </button>
      {!title && <GameIcon id={game} name={name} />}
      <span className="top-bar-title">{title ?? name}</span>
    </header>
  )
}
