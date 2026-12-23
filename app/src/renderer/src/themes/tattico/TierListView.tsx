import type { TierProps } from '../types'
import { TierView, type TierClasses } from '../../components/TierView'
import { Unit } from './Unit'

const classes: TierClasses = {
  root: 'tact-tier',
  head: 'tact-tier-head',
  switch: 'tact-switch',
  version: 'tact-dim',
  row: 'tact-tier-row',
  other: 'tact-other',
  unrated: 'tact-unrated',
  label: 'tact-tier-label',
  unmatched: 'tact-unmatched-entry'
}

export function TierListView({ owned, onOpen, ...lists }: TierProps): React.JSX.Element {
  return (
    <TierView
      {...lists}
      owned={owned}
      onOpen={onOpen}
      classes={classes}
      renderCharacter={(c, note, rankedAs) => (
        <Unit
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
