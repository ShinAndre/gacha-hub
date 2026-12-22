import { useState } from 'react'
import type { Build, ShowcaseCharacter } from '../../../shared/types'
import { buildVariants } from '../../../shared/builds'
import { toImgUrl } from '../../../shared/imgUrl'
import { normalizeName } from '../../../shared/names'
import { MISSING } from './themeHooks'

const norm = (s: string): string => normalizeName(s.replace(/^the\s+/i, ''))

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
  relicLayout = 'list'
}: {
  character: ShowcaseCharacter
  recommended: Build | null
  /** how the theme shows the worn relics */
  relicLayout?: 'list' | 'table'
}): React.JSX.Element {
  const [sel, setSel] = useState(0)
  const variants = recommended ? buildVariants(recommended) : []
  const v = variants[Math.min(sel, variants.length - 1)]
  const worn = character.sets.map((s) => norm(s.name))
  const anySets = variants.some((x) => x.sets.length > 0)
  const mismatch = anySets && !variants.some((x) => x.sets.some((r) => worn.includes(norm(r))))
  const list = (a: string[]): string => (a.length ? a.join(', ') : MISSING)
  return (
    <div className="equip-panel">
      <h3>{character.name}</h3>
      <section>
        <h4>Light cone</h4>
        {character.lightCone ? (
          <p>
            <img src={toImgUrl(character.lightCone.icon)} alt="" width={48} height={48} />{' '}
            <span>{character.lightCone.name}</span> Lv {character.lightCone.level} S{character.lightCone.rank}
          </p>
        ) : (
          <p>{MISSING}</p>
        )}
      </section>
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
                  <button key={x.name} type="button" aria-current={i === sel ? 'true' : undefined} onClick={() => setSel(i)}>
                    {x.name}
                  </button>
                ))}
              </div>
            )}
            <p>Light cones: {list(v.weapons)}</p>
            <p>{v.sets.length ? `Relic sets: ${v.sets.join(', ')}` : `Recommended sets: ${MISSING}`}</p>
            <p>Ornament sets: {list(v.planars)}</p>
            {mismatch && (
              <p className="equip-warning" role="alert">
                Different set from the recommended build
              </p>
            )}
          </>
        )}
      </section>
      <section>
        <h4>Final stats</h4>
        <ul className="final-stats">
          {character.finalStats.map((s) => (
            <li key={s.field}>
              {s.name}: <span>{s.display}</span>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h4>Traces</h4>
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
      <section>
        <h4>Relics</h4>
        {relicLayout === 'table' ? (
          <RelicTable relics={character.relics} />
        ) : (
          <ul className="relics">
            {character.relics.map((r, i) => (
              <li key={`${r.name}-${i}`} data-testid="relic">
                <img src={toImgUrl(r.icon)} alt="" width={40} height={40} /> <strong>{r.name}</strong> +{r.level} ·{' '}
                {r.main.name} {r.main.display}
                <small> {r.subs.map((s) => `${s.name} ${s.display}`).join(' · ')}</small>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
