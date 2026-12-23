import type { Build, ShowcaseCharacter, Stat } from '../../../../shared/types'
import { toImgUrl } from '../../../../shared/imgUrl'
import { buildVariants, wearsOtherSets } from '../../../../shared/builds'
import { MISSING } from '../../components/themeHooks'
import { statShare } from './statMax'

const Missing = (): React.JSX.Element => <p className="tact-missing">{MISSING}</p>

/** Yellow note: recommended sets of every build variant, plus a warning when none of them is worn. */
function RecommendedSets({
  worn,
  build
}: {
  worn: ShowcaseCharacter
  build: Build
}): React.JSX.Element | null {
  const recs = buildVariants(build)
    .map((v) => ({ name: v.name, sets: [...v.sets, ...v.planars].join(' + ') }))
    .filter((r) => r.sets)
  if (recs.length === 0) return null
  return (
    <div className="tact-rec">
      {wearsOtherSets(worn, build) && (
        <p role="alert">
          <b>Different set from the recommended build</b>
        </p>
      )}
      {recs.map((r, i) => (
        <p key={`${r.name}-${i}`}>
          Recommended{recs.length > 1 && ` for ${r.name}`}: <span>{r.sets}</span>
        </p>
      ))}
    </div>
  )
}

function StatRow({ stat }: { stat: Stat }): React.JSX.Element {
  const share = statShare(stat)
  return (
    <li>
      {/* the values are totals, so "Base ATK" (name of the first addend) would be wrong */}
      <span>{stat.name.replace(/^Base /, '')}</span>
      {share !== null && (
        <span className="tact-track" aria-hidden="true">
          <span style={{ width: `${share}%` }} />
        </span>
      )}
      <b>{stat.display}</b>
    </li>
  )
}

/** Worn light cone, sets and final stats (middle column). */
export function Loadout({
  worn,
  build
}: {
  worn: ShowcaseCharacter
  build: Build | null
}): React.JSX.Element {
  const cone = worn.lightCone
  return (
    <>
      <section className="tact-box" aria-label="Equipment">
        <h3>Equipment</h3>
        {cone ? (
          <div className="tact-lc">
            <img src={toImgUrl(cone.icon)} alt="" />
            <div>
              <b>{cone.name}</b>
              <p className="tact-dim">{`Level ${cone.level}, Superimposition ${cone.rank}`}</p>
            </div>
          </div>
        ) : (
          <p>
            Light cone: <span className="tact-missing">{MISSING}</span>
          </p>
        )}
        {worn.sets.length > 0 ? (
          <ul className="tact-sets">
            {worn.sets.map((s) => (
              <li key={s.name}>{`${s.name} (${s.num})`}</li>
            ))}
          </ul>
        ) : (
          <p>
            Active sets: <span className="tact-missing">{MISSING}</span>
          </p>
        )}
        {build && <RecommendedSets worn={worn} build={build} />}
      </section>
      <section className="tact-box" aria-label="Final stats">
        <h3>Final stats</h3>
        {worn.finalStats.length === 0 ? (
          <Missing />
        ) : (
          <ul className="tact-stats">
            {worn.finalStats.map((s) => (
              <StatRow key={s.field} stat={s} />
            ))}
          </ul>
        )}
      </section>
    </>
  )
}

/** Worn relics and trace levels (right column). */
export function Relics({ worn }: { worn: ShowcaseCharacter }): React.JSX.Element {
  return (
    <>
      <section className="tact-box" aria-label="Relics">
        <h3>Relics</h3>
        {worn.relics.length === 0 ? (
          <Missing />
        ) : (
          <ul className="tact-relics">
            {worn.relics.map((r, i) => (
              <li key={`${r.name}-${i}`}>
                <img src={toImgUrl(r.icon)} alt="" />
                <div>
                  <b>{`${r.main.name} ${r.main.display}`}</b>
                  <p className="tact-dim">{`${r.name} +${r.level}`}</p>
                  {r.subs.length === 0 ? (
                    <Missing />
                  ) : (
                    <p className="tact-subs">
                      {r.subs.map((s, si) => (
                        <span key={`${s.field}-${si}`}>{`${s.name} ${s.display}`}</span>
                      ))}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="tact-box" aria-label="Traces">
        <h3>Traces</h3>
        {worn.skills.length === 0 ? (
          <Missing />
        ) : (
          <ul className="tact-traces">
            {worn.skills.map((s, i) => (
              <li key={`${s.name}-${i}`}>
                <span>{s.name}</span> <b>{`${s.level}/${s.max}`}</b>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}
