import type { CSSProperties } from 'react'
import type { GridProps } from '../types'
import { toImgUrl } from '../../../../shared/imgUrl'
import { elementColor, onElementColor } from '../../../../shared/elements'

export function CharacterGrid({ characters, owned, onOpen }: GridProps): React.JSX.Element {
  return (
    <ul className="cine-grid">
      {characters.map((c) => {
        const has = owned.has(c.id)
        return (
          <li key={c.id}>
            <button
              type="button"
              className={`cine-card${has ? '' : ' not-owned'}`}
              style={{ '--el': elementColor(c.element), '--on-el': onElementColor(c.element) } as CSSProperties}
              aria-label={has ? c.name : `${c.name}, non posseduto`}
              onClick={() => onOpen(c.id)}
            >
              <img src={toImgUrl(c.icon)} alt="" loading="lazy" />
              <span className="cine-card-name">{c.name}</span>
              <span className="cine-card-stars" aria-hidden="true">
                {'★'.repeat(c.rarity)}
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
