import { useState, type CSSProperties } from 'react'
import type { Character, TierList } from '../../../../shared/types'
import type { TierProps } from '../types'
import { toImgUrl } from '../../../../shared/imgUrl'
import { elementColor, onElementColor } from '../../../../shared/elements'
import { disagreements, unratedCharacters } from '../../../../shared/tiers'
import { SourceBadge } from '../../components/SourceBadge'

const OTHER = 'Altro'

function tierIn(tl: TierList, id: string): string | null {
  for (const m of tl.modes) for (const e of m.entries) if (e.characterId === id) return e.tier
  return null
}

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
  const [src, setSrc] = useState(0)
  const [mode, setMode] = useState(0)
  if (tiers.length === 0) return null
  const si = Math.min(src, tiers.length - 1)
  const tl = tiers[si]
  const m = tl.modes[Math.min(mode, tl.modes.length - 1)]
  const byId = new Map(characters.map((c) => [c.id, c]))
  const gaps = disagreements(tiers)
  const others = tiers.filter((_, i) => i !== si)
  const noteFor = (id: string): string | undefined => {
    if (!gaps.has(id)) return undefined
    const parts = others.map((o) => [o.source, tierIn(o, id)] as const).filter(([, t]) => t !== null)
    return parts.map(([s, t]) => `${s}: ${t}`).join(' · ') || undefined
  }
  const unrated = unratedCharacters(characters, tiers)
  const state = sources?.[si]
  return (
    <div className="cine-tier">
      <div className="cine-tier-head">
        {tiers.length > 1 && (
          <div className="cine-switch" role="group" aria-label="Fonte">
            {tiers.map((t, i) => (
              <button key={t.source} type="button" aria-pressed={i === si} onClick={() => { setSrc(i); setMode(0) }}>
                {t.source}
              </button>
            ))}
          </div>
        )}
        {tl.modes.length > 1 && (
          <div className="cine-switch" role="group" aria-label="Modalità">
            {tl.modes.map((x, i) => (
              <button key={x.mode} type="button" aria-pressed={x === m} onClick={() => setMode(i)}>
                {x.mode}
              </button>
            ))}
          </div>
        )}
        {state && <SourceBadge source={state} sourceUpdated={tl.sourceUpdated} />}
        {tl.version && <span className="cine-dim">Versione {tl.version}</span>}
      </div>
      {m &&
        [...m.tiers, OTHER].map((t) => {
          const entries = m.entries.filter((e) => (t === OTHER ? !m.tiers.includes(e.tier) : e.tier === t))
          if (entries.length === 0) return null
          return (
            <section key={t} className="cine-tier-row" aria-label={`Tier ${t}`}>
              <h3 className="cine-tier-label">{t}</h3>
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
          )
        })}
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
