import type { FC } from 'react'
import type { TierProps } from '../themes/types'
import type { CardProps } from './ArtCard'
import { TierView, type TierClasses } from './TierView'

const classes: TierClasses = {
  root: 'part-tier',
  head: 'part-tier-head',
  switch: 'part-switch',
  version: 'part-dim',
  row: 'part-tier-row',
  other: 'part-tier-minor',
  unrated: 'part-tier-minor',
  label: 'part-tier-label',
  unmatched: 'part-tier-unmatched'
}

/** Tier list of the dark themes, drawn with a theme's cards. */
export function CardTierView({
  owned,
  onOpen,
  Card,
  ...lists
}: TierProps & { Card: FC<CardProps> }): React.JSX.Element {
  return (
    <TierView
      {...lists}
      owned={owned}
      onOpen={onOpen}
      classes={classes}
      renderCharacter={(c, note, rankedAs) => (
        <Card
          character={c}
          size="tier"
          owned={owned.has(c.id)}
          onOpen={onOpen}
          note={note}
          rankedAs={rankedAs}
        />
      )}
    />
  )
}
