import type { TierProps } from '../types'
import { toImgUrl } from '../../../../shared/imgUrl'
import { SourceBadge } from '../../components/SourceBadge'
import { useTierView } from '../../components/themeHooks'
import { Card } from './Card'

export function TierListView({ tiers, sources, characters, owned, onOpen }: TierProps): React.JSX.Element | null {
  const view = useTierView(tiers, sources, characters)
  if (!view) return null
  const { list, sourceIndex, modeIndex, rows, byId, noteFor, unrated, state, selectSource, selectMode } = view
  return (
    <div className="coll-tier">
      <div className="coll-tier-head">
        {tiers.length > 1 && (
          <div className="coll-switch" role="group" aria-label="Source">
            {tiers.map((t, i) => (
              <button key={t.source} type="button" aria-pressed={i === sourceIndex} onClick={() => selectSource(i)}>
                {t.source}
              </button>
            ))}
          </div>
        )}
        {list.modes.length > 1 && (
          <div className="coll-switch" role="group" aria-label="Mode">
            {list.modes.map((x, i) => (
              <button key={x.mode} type="button" aria-pressed={i === modeIndex} onClick={() => selectMode(i)}>
                {x.mode}
              </button>
            ))}
          </div>
        )}
        {state && <SourceBadge source={state} sourceUpdated={list.sourceUpdated} />}
        {list.version && <span className="coll-dim">Version {list.version}</span>}
      </div>
      {rows.map(({ tier, entries }) => (
        <section key={tier} className="coll-tier-row" aria-label={`Tier ${tier}`}>
          <h3 className="coll-tier-label">{tier}</h3>
          <ul>
            {entries.map((e, i) => {
              const c = e.characterId ? byId.get(e.characterId) : undefined
              return (
                <li key={`${e.sourceName}-${i}`}>
                  {c ? (
                    <Card character={c} owned={owned.has(c.id)} onOpen={onOpen} note={noteFor(c.id)} small />
                  ) : (
                    <span className="coll-unmatched-entry">
                      {e.sourceIcon && <img src={toImgUrl(e.sourceIcon)} alt="" loading="lazy" />}
                      <span>{e.sourceName}</span>
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      ))}
      {unrated.length > 0 && (
        <section className="coll-tier-row coll-unrated" aria-label="Not rated yet">
          <h3 className="coll-tier-label">Not rated yet</h3>
          <ul>
            {unrated.map((c) => (
              <li key={c.id}>
                <Card character={c} owned={owned.has(c.id)} onOpen={onOpen} small />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
