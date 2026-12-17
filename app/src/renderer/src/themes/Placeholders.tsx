import type { DetailProps, GridProps, TierProps } from './types'
import { disagreements, unratedCharacters } from '../../../shared/tiers'
import { SourceBadge } from '../components/SourceBadge'

// Segnaposto finché le Task 12-14 non portano le viste dei temi.
export function PlaceholderGrid({ characters, owned, onOpen }: GridProps): React.JSX.Element {
  return (
    <ul className="placeholder-grid">
      {characters.map((c) => (
        <li key={c.id}>
          <button type="button" onClick={() => onOpen(c.id)}>
            {c.name}
            {owned.has(c.id) ? ' (posseduto)' : ''}
          </button>
        </li>
      ))}
    </ul>
  )
}

export function PlaceholderDetail({ character, owned, onToggleOwned }: DetailProps): React.JSX.Element {
  return (
    <div>
      <h2>{character.name}</h2>
      <button type="button" onClick={onToggleOwned}>
        {owned ? 'Posseduto' : 'Non posseduto'}
      </button>
    </div>
  )
}

export function PlaceholderTier({ tiers, sources, characters }: TierProps): React.JSX.Element | null {
  if (tiers.length === 0) return null
  const unrated = unratedCharacters(characters, tiers)
  const gaps = disagreements(tiers)
  return (
    <>
      {tiers.map((t, i) => (
        <p key={t.source}>
          {sources?.[i] ? <SourceBadge source={sources[i]} sourceUpdated={t.sourceUpdated} /> : t.source}
        </p>
      ))}
      {gaps.size > 0 && (
        <p>
          Fonti in disaccordo: {characters.filter((c) => gaps.has(c.id)).map((c) => c.name).join(', ')}
        </p>
      )}
      {unrated.length > 0 && <p>Non ancora valutati: {unrated.map((c) => c.name).join(', ')}</p>}
    </>
  )
}
