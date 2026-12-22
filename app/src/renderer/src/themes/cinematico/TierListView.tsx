import type { CSSProperties } from 'react'
import type { Character } from '../../../../shared/types'
import type { TierProps } from '../types'
import { toImgUrl } from '../../../../shared/imgUrl'
import { elementColor, onElementColor } from '../../../../shared/elements'
import { SourceBadge } from '../../components/SourceBadge'
import { useTierView } from '../../components/themeHooks'

function Avatar({ c, owned, onOpen, note }: { c: Character; owned: boolean; onOpen: (id: string) => void; note?: string }): React.JSX.Element {
  return (
    <button
      type="button"
      className={`cine-tier-entry${owned ? '' : ' not-owned'}`}
      style={{ '--el': elementColor(c.element), '--on-el': onElementColor(c.element) } as CSSProperties}
      onClick={() => onOpen(c.id)}
    >
      <img src={toImgUrl(c.icon)} alt="" loading="lazy" />
      <span className="cine-tier-name">{c.name}</span>
      {note && (
        <span className="cine-gap" title="Le fonti non concordano">
          {note}
        </span>
      )}
    </button>
  )
}

export function TierListView({ tiers, sources, characters, owned, onOpen }: TierProps): React.JSX.Element | null {
  const view = useTierView(tiers, sources, characters)
  if (!view) return null
  const { list, sourceIndex, modeIndex, rows, byId, noteFor, unrated, state, selectSource, selectMode } = view
  return (
    <div className="cine-tier">
      <div className="cine-tier-head">
        {tiers.length > 1 && (
          <div className="cine-switch" role="group" aria-label="Fonte">
            {tiers.map((t, i) => (
              <button key={t.source} type="button" aria-pressed={i === sourceIndex} onClick={() => selectSource(i)}>
                {t.source}
              </button>
            ))}
          </div>
        )}
        {list.modes.length > 1 && (
          <div className="cine-switch" role="group" aria-label="Modalità">
            {list.modes.map((x, i) => (
              <button key={x.mode} type="button" aria-pressed={i === modeIndex} onClick={() => selectMode(i)}>
                {x.mode}
              </button>
            ))}
          </div>
        )}
        {state && <SourceBadge source={state} sourceUpdated={list.sourceUpdated} />}
        {list.version && <span className="cine-dim">Versione {list.version}</span>}
      </div>
      {rows.map(({ tier, entries }) => (
        <section key={tier} className="cine-tier-row" aria-label={`Tier ${tier}`}>
          <h3 className="cine-tier-label">{tier}</h3>
          <ul>
            {entries.map((e, i) => {
              const c = e.characterId ? byId.get(e.characterId) : undefined
              return (
                <li key={`${e.sourceName}-${i}`}>
                  {c ? (
                    <Avatar c={c} owned={owned.has(c.id)} onOpen={onOpen} note={noteFor(c.id)} />
                  ) : (
                    <span className="cine-tier-entry cine-unmatched-entry">
                      {e.sourceIcon && <img src={toImgUrl(e.sourceIcon)} alt="" loading="lazy" />}
                      <span className="cine-tier-name">{e.sourceName}</span>
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      ))}
      {unrated.length > 0 && (
        <section className="cine-tier-row cine-unrated" aria-label="Non ancora valutati">
          <h3 className="cine-tier-label">Non ancora valutati</h3>
          <ul>
            {unrated.map((c) => (
              <li key={c.id}>
                <Avatar c={c} owned={owned.has(c.id)} onOpen={onOpen} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
