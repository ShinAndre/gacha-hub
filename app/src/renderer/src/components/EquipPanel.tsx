import { useState } from 'react'
import type { Build, ShowcaseCharacter } from '../../../shared/types'
import { buildVariants, wearsOtherSets } from '../../../shared/builds'
import { toImgUrl } from '../../../shared/imgUrl'
import { MISSING } from './themeHooks'

function RelicTable({ relics }: { relics: ShowcaseCharacter['relics'] }): React.JSX.Element {
  if (relics.length === 0) return <p>{MISSING}</p>
  return (
    <table className="relic-table" aria-label="Relics">
      <tbody>
        {relics.map((r, i) => (
          <tr key={`${r.name}-${i}`}>
            <td>
              <img src={toImgUrl(r.icon)} alt="" width={30} height={30} />
            </td>
            <th scope="row">
              <b>
                {r.main.name} {r.main.display}
              </b>
              <span>
                {r.name} +{r.level}
              </span>
            </th>
            <td>
              {r.subs.length === 0 && MISSING}
              {r.subs.map((s, si) => (
                <span key={`${s.field}-${si}`}>
                  {s.name} {s.display}
                </span>
              ))}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function EquipPanel({
  character,
  recommended,
  relicLayout = 'list',
  embedded = false
}: {
  character: ShowcaseCharacter
  recommended: Build | null
  /** how the theme shows the worn relics */
  relicLayout?: 'list' | 'table'
  /** inside a detail that already shows the name, the active sets and the recommended build: only the set warning is kept */
  embedded?: boolean
}): React.JSX.Element {
  const [sel, setSel] = useState(0)
  const variants = recommended ? buildVariants(recommended) : []
  const v = variants[Math.min(sel, variants.length - 1)]
  const mismatch = !!recommended && wearsOtherSets(character, recommended)
  const list = (a: string[]): string => (a.length ? a.join(', ') : MISSING)
  const H = embedded ? 'h3' : 'h4'
  const warning = mismatch && (
    <p className="equip-warning" role="alert">
      Different set from the recommended build
    </p>
  )
  const traces = (
    <section key="traces">
      <H>Traces</H>
      {character.skills.length === 0 ? (
        <p>{MISSING}</p>
      ) : (
        <ul>
          {character.skills.map((s) => (
            <li key={s.name}>
              {s.name} {s.level}/{s.max}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
  const relics = (
    <section key="relics">
      <H>Relics</H>
      {relicLayout === 'table' ? (
        <RelicTable relics={character.relics} />
      ) : (
        <ul className="relics">
          {character.relics.length === 0 && <li>{MISSING}</li>}
          {character.relics.map((r, i) => (
            <li key={`${r.name}-${i}`} data-testid="relic">
              <img src={toImgUrl(r.icon)} alt="" width={40} height={40} /> <strong>{r.name}</strong>{' '}
              +{r.level} · {r.main.name} {r.main.display}
              <small> {r.subs.map((s) => `${s.name} ${s.display}`).join(' · ') || MISSING}</small>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
  return (
    <div className="equip-panel">
      {!embedded && <h3>{character.name}</h3>}
      <section className="equip-cone">
        <H>Light cone</H>
        {character.lightCone ? (
          <p>
            <img src={toImgUrl(character.lightCone.icon)} alt="" width={48} height={48} />{' '}
            <span>{character.lightCone.name}</span> Lv {character.lightCone.level} S
            {character.lightCone.rank}
          </p>
        ) : (
          <p>{MISSING}</p>
        )}
      </section>
      {embedded ? (
        warning
      ) : (
        <>
          <section>
            <h4>Set</h4>
            {character.sets.length === 0 ? (
              <p>{MISSING}</p>
            ) : (
              <ul>
                {character.sets.map((s) => (
                  <li key={s.name}>
                    <span>{s.name}</span> ({s.num})
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section>
            <h4>Recommended build</h4>
            {!v ? (
              <p>{MISSING}</p>
            ) : (
              <>
                {variants.length > 1 && (
                  <div className="variant-select">
                    {variants.map((x, i) => (
                      <button
                        key={x.name}
                        type="button"
                        className="shell-button"
                        aria-current={i === sel ? 'true' : undefined}
                        onClick={() => setSel(i)}
                      >
                        {x.name}
                      </button>
                    ))}
                  </div>
                )}
                <p>Light cones: {list(v.weapons)}</p>
                <p>
                  {v.sets.length
                    ? `Relic sets: ${v.sets.join(', ')}`
                    : `Recommended sets: ${MISSING}`}
                </p>
                <p>Ornament sets: {list(v.planars)}</p>
                {warning}
              </>
            )}
          </section>
        </>
      )}
      <section>
        <H>Final stats</H>
        <ul className="final-stats">
          {character.finalStats.length === 0 && <li>{MISSING}</li>}
          {character.finalStats.map((s) => (
            <li key={s.field}>
              {s.name}: <span>{s.display}</span>
            </li>
          ))}
        </ul>
      </section>
      {embedded ? [relics, traces] : [traces, relics]}
    </div>
  )
}
