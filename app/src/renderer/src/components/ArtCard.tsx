import type { FC } from 'react'
import type { Character } from '../../../shared/types'
import type { GridProps } from '../themes/types'
import { toImgUrl } from '../../../shared/imgUrl'
import { DisagreementNote, RankedAs } from './TierView'
import { elementStyle } from './themeHooks'

/** What a theme's card receives; `size` is `tier` in the tier list. */
export interface CardProps {
  character: Character
  owned: boolean
  onOpen: (id: string) => void
  size?: 'grid' | 'tier'
  /** tier given by the other source when they disagree */
  note?: string
  /** what the source ranks, when it is not the character's own name */
  rankedAs?: string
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
  picture = 'art',
  mark
}: CardProps & {
  className: string
  picture?: 'art' | 'icon'
  mark?: string
}): React.JSX.Element {
  return (
    <button
      type="button"
      className={['art-card', `art-card-${size}`, className, owned ? '' : 'not-owned']
        .filter(Boolean)
        .join(' ')}
      style={elementStyle(c.element)}
      aria-label={[c.name, rankedAs, owned ? '' : 'not owned', note].filter(Boolean).join(', ')}
      onClick={() => onOpen(c.id)}
    >
      <span className="art-card-in">
        <img src={toImgUrl(c[picture])} alt="" loading="lazy" />
        {mark && c.rarity > 0 && (
          <span className="art-card-rarity" aria-hidden="true">
            {mark.repeat(c.rarity)}
          </span>
        )}
        <span className="art-card-name">
          {c.name}
          <RankedAs name={rankedAs} />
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
