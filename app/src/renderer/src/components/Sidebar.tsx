import { useEffect, useRef } from 'react'
import { GAMES } from '../../../shared/games'
import type { GameId } from '../../../shared/types'
import { useLastUpdate } from '../hooks'
import { useStore } from '../store'
import { GameIcon } from './GameIcon'
import { updatedWhen } from './when'

export function Sidebar({
  current,
  onSelect,
  onSettings,
  progress,
  clips = null
}: {
  current: GameId
  onSelect: (g: GameId) => void
  onSettings: () => void
  progress: { done: number; total: number } | null
  /** skill animations downloaded in advance */
  clips?: { done: number; total: number } | null
}): React.JSX.Element {
  const { refreshing } = useStore()
  const { at, behind } = useLastUpdate()
  // One line: in a low window the list of games needs the room.
  let status = [
    at && `Updated ${updatedWhen(at)}`,
    behind > 0 && `${behind} ${behind === 1 ? 'source' : 'sources'} not updated`
  ]
    .filter(Boolean)
    .join(' · ')
  if (refreshing) status = 'Updating…'
  if (progress && progress.done < progress.total)
    status = `Images: ${progress.done}/${progress.total}`
  else if (clips && clips.done < clips.total) status = `Animations: ${clips.done}/${clips.total}`
  const nav = useRef<HTMLElement>(null)
  // In a low window the list scrolls: the game being shown must not be out of sight.
  useEffect(() => {
    const list = nav.current
    if (!list || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() =>
      list.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' })
    )
    observer.observe(list)
    return () => observer.disconnect()
  }, [current])
  return (
    <aside className="sidebar">
      {/* shown by the themes that have a place for it */}
      <p className="brand">
        Gacha <span>Hub</span>
      </p>
      <nav ref={nav} aria-label="Games">
        {GAMES.map((g) => (
          <button
            key={g.id}
            type="button"
            className={g.id === current ? 'active' : ''}
            aria-current={g.id === current ? 'true' : undefined}
            style={{ '--game': g.color } as React.CSSProperties}
            onClick={() => onSelect(g.id)}
          >
            <GameIcon id={g.id} name={g.name} />
            {g.name}
          </button>
        ))}
      </nav>
      <div className="sidebar-foot">
        {status && <p>{status}</p>}
        <button type="button" onClick={onSettings}>
          Settings
        </button>
      </div>
    </aside>
  )
}
