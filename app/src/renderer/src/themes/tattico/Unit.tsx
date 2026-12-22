import type { Character } from '../../../../shared/types'
import { toImgUrl } from '../../../../shared/imgUrl'
import { DisagreementNote } from '../../components/TierView'
import { characterTraits, elementStyle } from '../../components/themeHooks'

/** Cut-corner plate of a character: `grid` with traits, `strip` for the roster above the dossier, `tier` for the tier list. */
export function Unit({
  character: c,
  size,
  owned,
  onOpen,
  current = false,
  note
}: {
  character: Character
  size: 'grid' | 'strip' | 'tier'
  owned: boolean
  onOpen: (id: string) => void
  /** the open character */
  current?: boolean
  /** tier given by the other source when they disagree */
  note?: string
}): React.JSX.Element {
  const traits = characterTraits(c)
  return (
    <button
      type="button"
      className={`tact-unit tact-unit-${size}${owned ? '' : ' not-owned'}`}
      style={elementStyle(c.element)}
      aria-label={[c.name, owned ? '' : 'not owned', note].filter(Boolean).join(', ')}
      aria-current={current ? 'true' : undefined}
      onClick={() => onOpen(c.id)}
    >
      <img src={toImgUrl(c.icon)} alt="" loading="lazy" />
      <span className="tact-unit-text">
        <span className="tact-unit-name">{c.name}</span>
        {size === 'grid' && (
          <>
            {traits.length > 0 && <small>{traits.join(', ')}</small>}
            <small aria-hidden="true">{'★'.repeat(c.rarity)}</small>
          </>
        )}
        <DisagreementNote note={note} className="tact-gap" />
      </span>
    </button>
  )
}
