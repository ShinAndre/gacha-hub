import type { GridProps } from '../types'
import { Picture } from '../../components/Picture'
import { elementStyle } from '../../components/themeHooks'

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
              style={elementStyle(c.element)}
              aria-label={has ? c.name : `${c.name}, not owned`}
              data-character={c.id}
              onClick={() => onOpen(c.id)}
            >
              <Picture url={c.icon} shape="face" alt="" loading="lazy" />
              <span className="cine-card-name">{c.name}</span>
              {c.rarity > 0 && (
                <span className="cine-card-stars" aria-hidden="true">
                  {'★'.repeat(c.rarity)}
                </span>
              )}
            </button>
          </li>
        )
      })}
    </ul>
  )
}
