import type { TierProps } from '../types'
import { TierView, type TierClasses } from '../../components/TierView'
import { Card } from './Card'

const classes: TierClasses = {
  root: 'coll-tier',
  head: 'coll-tier-head',
  switch: 'coll-switch',
  version: 'coll-dim',
  row: 'coll-tier-row',
  other: 'coll-other',
  unrated: 'coll-unrated',
  label: 'coll-tier-label',
  unmatched: 'coll-unmatched-entry'
}

export function TierListView({ owned, onOpen, ...lists }: TierProps): React.JSX.Element {
  return (
    <TierView
      {...lists}
      owned={owned}
      onOpen={onOpen}
      classes={classes}
      renderCharacter={(c, note, rankedAs) => (
        <Card
          character={c}
          owned={owned.has(c.id)}
          onOpen={onOpen}
          note={note}
          rankedAs={rankedAs}
          small
        />
      )}
    />
  )
}
