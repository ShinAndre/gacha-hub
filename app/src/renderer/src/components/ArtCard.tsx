import type { FC } from 'react'
import type { Character } from '../../../shared/types'
import type { GridProps } from '../themes/types'
import { Picture } from './Picture'
import { DisagreementNote, RankedAs } from './TierView'
import { cardLabel, elementStyle } from './themeHooks'

/** What a theme's card receives; `size` is `tier` in the tier list. */
export interface CardProps {
  character: Character
  owned: boolean
  onOpen: (id: string) => void
  size?: 'grid' | 'tier'
  /** tier given by the other source when they disagree */
  note?: string
  /** what the source ranks, when it is not the character's own name */
  rankedAs?: string[]
}

/** Character card of the dark themes: picture, name and, with `mark`, one mark per rarity level. */
export function ArtCard({
  character: c,
  owned,
  onOpen,
  size = 'grid',
  note,
  rankedAs,
  className,
  shape = size === 'tier' ? 'face' : 'card',
  mark
}: CardProps & {
  className: string
  /** place of the picture; the tier list always shows the face */
  shape?: 'face' | 'card'
  mark?: string
}): React.JSX.Element {
  return (
    <button
      type="button"
      className={['art-card', `art-card-${size}`, className, owned ? '' : 'not-owned']
        .filter(Boolean)
        .join(' ')}
      style={elementStyle(c.element)}
      aria-label={cardLabel(c.name, owned, note, rankedAs)}
      data-character={c.id}
      onClick={() => onOpen(c.id)}
    >
      <span className="art-card-in">
        <Picture url={size === 'tier' ? c.icon : c.art} shape={shape} loading="lazy" />
        {mark && c.rarity > 0 && (
          <span className="art-card-rarity" aria-hidden="true">
            {mark.repeat(c.rarity)}
          </span>
        )}
        <span className="art-card-name">
          {c.name}
          <RankedAs names={rankedAs} />
        </span>
      </span>
      <DisagreementNote note={note} className="art-card-note" />
    </button>
  )
}

/** Grid of a theme's cards. */
export function CardGrid({
  characters,
  owned,
  onOpen,
  Card
}: GridProps & { Card: FC<CardProps> }): React.JSX.Element {
  return (
    <ul className="part-grid">
      {characters.map((c) => (
        <li key={c.id}>
          <Card character={c} owned={owned.has(c.id)} onOpen={onOpen} />
        </li>
      ))}
    </ul>
  )
}
