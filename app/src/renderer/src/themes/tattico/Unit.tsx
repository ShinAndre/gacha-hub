import type { Character } from '../../../../shared/types'
import { Picture } from '../../components/Picture'
import { DisagreementNote, RankedAs } from '../../components/TierView'
import { cardLabel, characterTraits, elementStyle } from '../../components/themeHooks'

/** Cut-corner plate of a character: `grid` with traits, `strip` for the roster above the dossier, `tier` for the tier list. */
export function Unit({
  character: c,
  size,
  owned,
  onOpen,
  current = false,
  note,
  rankedAs
}: {
  character: Character
  size: 'grid' | 'strip' | 'tier'
  owned: boolean
  onOpen: (id: string) => void
  /** the open character */
  current?: boolean
  /** tier given by the other source when they disagree */
  note?: string
  /** what the source ranks, when it is not the character's own name */
  rankedAs?: string[]
}): React.JSX.Element {
  const traits = characterTraits(c)
  return (
    <button
      type="button"
      className={`tact-unit tact-unit-${size}${owned ? '' : ' not-owned'}`}
      style={elementStyle(c.element)}
      aria-label={cardLabel(c.name, owned, note, rankedAs)}
      aria-current={current ? 'true' : undefined}
      data-character={c.id}
      onClick={() => onOpen(c.id)}
    >
      <Picture url={c.icon} shape="face" alt="" loading="lazy" />
      <span className="tact-unit-text">
        <span className="tact-unit-name">{c.name}</span>
        <RankedAs names={rankedAs} />
        {size === 'grid' && (
          <>
            {traits.length > 0 && <small>{traits.join(', ')}</small>}
            {c.rarity > 0 && <small aria-hidden="true">{'★'.repeat(c.rarity)}</small>}
          </>
        )}
        <DisagreementNote note={note} className="tact-gap" />
      </span>
    </button>
  )
}
