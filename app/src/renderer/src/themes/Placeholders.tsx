import type { DetailProps, GridProps, TierProps } from './types'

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

export function PlaceholderTier({ tiers }: TierProps): React.JSX.Element {
  return <p>{tiers.map((t) => t.source).join(', ')}</p>
}
