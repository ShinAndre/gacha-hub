import type { Character } from '../../../../shared/types'
import type { TierProps } from '../types'
import { Picture } from '../../components/Picture'
import { DisagreementNote, RankedAs, TierView, type TierClasses } from '../../components/TierView'
import { cardLabel, elementStyle } from '../../components/themeHooks'

function Avatar({
  c,
  owned,
  onOpen,
  note,
  rankedAs
}: {
  c: Character
  owned: boolean
  onOpen: (id: string) => void
  note?: string
  rankedAs?: string[]
}): React.JSX.Element {
  return (
    <button
      type="button"
      className={`cine-tier-entry${owned ? '' : ' not-owned'}`}
      style={elementStyle(c.element)}
      aria-label={cardLabel(c.name, owned, note, rankedAs)}
      data-character={c.id}
      onClick={() => onOpen(c.id)}
    >
      <Picture url={c.icon} shape="face" alt="" loading="lazy" />
      <span className="cine-tier-name">{c.name}</span>
      <RankedAs names={rankedAs} />
      <DisagreementNote note={note} className="cine-gap" />
    </button>
  )
}

const classes: TierClasses = {
  root: 'cine-tier',
  head: 'cine-tier-head',
  switch: 'cine-switch',
  version: 'cine-dim',
  row: 'cine-tier-row',
  unrated: 'cine-unrated',
  label: 'cine-tier-label',
  unmatched: 'cine-tier-entry cine-unmatched-entry',
  unmatchedName: 'cine-tier-name'
}

export function TierListView({ owned, onOpen, ...lists }: TierProps): React.JSX.Element {
  return (
    <TierView
      {...lists}
      owned={owned}
      onOpen={onOpen}
      classes={classes}
      renderCharacter={(c, note, rankedAs) => (
        <Avatar c={c} owned={owned.has(c.id)} onOpen={onOpen} note={note} rankedAs={rankedAs} />
      )}
    />
  )
}
