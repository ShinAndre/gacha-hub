import type { Character } from '../../../../shared/types'
import type { TierProps } from '../types'
import { toImgUrl } from '../../../../shared/imgUrl'
import { DisagreementNote, TierView, type TierClasses } from '../../components/TierView'
import { elementStyle } from '../../components/themeHooks'

function Avatar({ c, owned, onOpen, note }: { c: Character; owned: boolean; onOpen: (id: string) => void; note?: string }): React.JSX.Element {
  return (
    <button
      type="button"
      className={`cine-tier-entry${owned ? '' : ' not-owned'}`}
      style={elementStyle(c.element)}
      onClick={() => onOpen(c.id)}
    >
      <img src={toImgUrl(c.icon)} alt="" loading="lazy" />
      <span className="cine-tier-name">{c.name}</span>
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
      classes={classes}
      renderCharacter={(c, note) => <Avatar c={c} owned={owned.has(c.id)} onOpen={onOpen} note={note} />}
    />
  )
}
