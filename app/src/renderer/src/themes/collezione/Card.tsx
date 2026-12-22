import type { Character } from '../../../../shared/types'
import { toImgUrl } from '../../../../shared/imgUrl'
import { characterTraits, elementStyle } from '../../components/themeHooks'

/** Collectible 3:4 card: gold frame for rarity 5 (r5), purple below (r4). */
export function Card({
  character: c,
  owned,
  onOpen,
  current = false,
  small = false,
  note
}: {
  character: Character
  owned: boolean
  onOpen: (id: string) => void
  /** the card of the open character */
  current?: boolean
  /** tier list size: name only */
  small?: boolean
  /** tier given by the other source when they disagree */
  note?: string
}): React.JSX.Element {
  const traits = characterTraits(c)
  const className = [
    'coll-card',
    c.rarity >= 5 ? 'r5' : 'r4',
    small ? 'coll-card-small' : '',
    owned ? '' : 'not-owned'
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <button
      type="button"
      className={className}
      style={elementStyle(c.element)}
      aria-label={[c.name, owned ? '' : 'not owned', note].filter(Boolean).join(', ')}
      aria-current={current ? 'true' : undefined}
      onClick={() => onOpen(c.id)}
    >
      <span className="coll-card-in">
        <img src={toImgUrl(c.art)} alt="" loading="lazy" />
        <span className="coll-card-name">
          <span>{c.name}</span>
          {!small && traits.length > 0 && <small>{traits.join(', ')}</small>}
        </span>
      </span>
      {note && (
        <span className="coll-gap" title="The sources disagree">
          {note}
        </span>
      )}
    </button>
  )
}
