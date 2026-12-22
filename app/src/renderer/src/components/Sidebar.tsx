import { GAMES } from '../../../shared/games'
import type { GameId } from '../../../shared/types'

export function Sidebar({
  current,
  onSelect,
  onSettings,
  progress
}: {
  current: GameId
  onSelect: (g: GameId) => void
  onSettings: () => void
  progress: { done: number; total: number } | null
}): React.JSX.Element {
  const showProgress = progress && progress.total > 0 && progress.done < progress.total
  return (
    <aside className="sidebar">
      {/* shown by the themes that have a place for it */}
      <p className="brand">
        Gacha <span>Hub</span>
      </p>
      <nav aria-label="Games">
        {GAMES.map((g) => (
          <button
            key={g.id}
            type="button"
            className={g.id === current ? 'active' : ''}
            aria-current={g.id === current ? 'true' : undefined}
            style={{ '--game': g.color } as React.CSSProperties}
            onClick={() => onSelect(g.id)}
          >
            {g.name}
          </button>
        ))}
      </nav>
      <div className="sidebar-foot">
        {showProgress && <p className="image-progress">Images: {progress.done}/{progress.total}</p>}
        <button type="button" onClick={onSettings}>
          Settings
        </button>
      </div>
    </aside>
  )
}
