import { useEffect, useRef } from 'react'
import type { Build, Character, SourceState } from '../../../../shared/types'
import type { DetailProps } from '../types'
import { toImgUrl } from '../../../../shared/imgUrl'
import { buildErrorMessage } from '../../../../shared/sourceErrors'
import { missingMembers, teamMembers } from '../../../../shared/builds'
import { BUILD_INDEX_URL } from '../../../../shared/sources'
import { SourceBadge } from '../../components/SourceBadge'
import { EquipPanel } from '../../components/EquipPanel'
import { characterTraits, elementStyle, MISSING, useBuildVariant, usePortrait } from '../../components/themeHooks'
import { Card } from './Card'

function Values({ items }: { items: string[] }): React.JSX.Element {
  if (items.length === 0) return <span className="coll-missing">{MISSING}</span>
  return (
    <ul>
      {items.map((s, i) => (
        <li key={`${s}-${i}`}>{s}</li>
      ))}
    </ul>
  )
}

function Portrait({ character }: { character: Character }): React.JSX.Element {
  const { src, onError } = usePortrait(character)
  return <img className="coll-portrait" src={src} alt={`Portrait of ${character.name}`} onError={onError} />
}

function BuildBlock({ character, build, buildState }: { character: Character; build: Build | null; buildState: SourceState | null }): React.JSX.Element {
  if (build) return <BuildContent build={build} buildState={buildState} />
  if (!buildState) return <p className="coll-dim">Loading build…</p>
  const url = BUILD_INDEX_URL[character.game]
  return (
    <div className="coll-rec">
      <b>Build unavailable</b>
      <p title={buildState.error}>{buildErrorMessage(buildState.error)}</p>
      {url && (
        <button type="button" className="coll-button" onClick={() => void window.hub.openExternal(url)}>
          Open the source ({buildState.label})
        </button>
      )}
    </div>
  )
}

function BuildContent({ build, buildState }: { build: Build; buildState: SourceState | null }): React.JSX.Element {
  const { variants, variant: v, selected, select } = useBuildVariant(build)
  const [cone, ...altCones] = v.weapons
  const mains = Object.entries(v.mainStats)
  return (
    <section aria-label="Recommended build">
      <h3>Recommended build</h3>
      {buildState && <SourceBadge source={buildState} sourceUpdated={build.sourceUpdated} />}
      {variants.length > 1 && (
        <div className="coll-switch" role="group" aria-label="Build variants">
          {variants.map((x, i) => (
            <button key={`${x.name}-${i}`} type="button" aria-pressed={i === selected} onClick={() => select(i)}>
              {x.name}
            </button>
          ))}
        </div>
      )}
      <div className="coll-lc">
        <span className="coll-dim">Light cone</span>
        {cone ? <b>{cone}</b> : <span className="coll-missing">{MISSING}</span>}
        {altCones.length > 0 && (
          <>
            <span className="coll-dim">Alternatives</span>
            <Values items={altCones} />
          </>
        )}
      </div>
      <table className="coll-table" aria-label="Recommended relics">
        <tbody>
          <tr>
            <th scope="row">Relic sets</th>
            <td>
              <Values items={v.sets} />
            </td>
          </tr>
          <tr>
            <th scope="row">Ornament sets</th>
            <td>
              <Values items={v.planars} />
            </td>
          </tr>
          {mains.length === 0 ? (
            <tr>
              <th scope="row">Main stats</th>
              <td>
                <Values items={[]} />
              </td>
            </tr>
          ) : (
            mains.map(([slot, val]) => (
              <tr key={slot}>
                <th scope="row">{slot}</th>
                <td>
                  <b>{val}</b>
                </td>
              </tr>
            ))
          )}
          <tr>
            <th scope="row">Substats</th>
            <td>{v.subStats.length > 0 ? v.subStats.join(' › ') : <Values items={[]} />}</td>
          </tr>
          <tr>
            <th scope="row">Trace priority</th>
            <td>{build.skillPriority ?? <Values items={[]} />}</td>
          </tr>
        </tbody>
      </table>
      {build.summary && <p className="coll-rec">{build.summary}</p>}
      <button type="button" className="coll-button" onClick={() => void window.hub.openExternal(build.sourceUrl)}>
        Open on {build.source}
      </button>
    </section>
  )
}

function Teams({ build, characters, ownedSet }: { build: Build; characters: Character[]; ownedSet: Set<string> }): React.JSX.Element {
  return (
    <section aria-label="Recommended teams">
      <h3>Recommended teams</h3>
      {build.teams.length === 0 ? (
        <p className="coll-missing">{MISSING}</p>
      ) : (
        <ul className="coll-teams">
          {build.teams.map((t, ti) => {
            const members = teamMembers(t.members, characters, ownedSet)
            const missing = missingMembers(members)
            return (
              <li key={`${t.name}-${ti}`}>
                <b>{t.name}</b>
                <ul className="coll-roster">
                  {members.map((m, i) => (
                    <li key={`${m.name}-${i}`} className={m.owned ? undefined : 'not-owned'}>
                      {m.character ? (
                        <img
                          src={toImgUrl(m.character.icon)}
                          alt={m.character.name}
                          title={m.character.name}
                          style={elementStyle(m.character.element)}
                        />
                      ) : (
                        <span>{m.name}</span>
                      )}
                    </li>
                  ))}
                </ul>
                {missing.length === 0 ? (
                  <p className="coll-ok">You can build it</p>
                ) : (
                  <p className="coll-warn">{`Missing: ${missing.join(', ')}`}</p>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

/** Side panel of the open character. Remount (key) per character: selections, scroll and focus start over. */
function Panel({
  character,
  build,
  buildState,
  owned,
  onToggleOwned,
  showcase,
  characters,
  ownedSet
}: Omit<DetailProps, 'onOpen'>): React.JSX.Element {
  const chips = [...characterTraits(character), ...(showcase?.sets ?? []).map((s) => `${s.name} (${s.num})`)]
  const heading = useRef<HTMLHeadingElement>(null)
  // Runs once per character (keyed): keyboard users land here instead of tabbing through the shelf.
  useEffect(() => heading.current?.focus(), [])
  return (
    <aside className="coll-panel" aria-label={character.name} style={elementStyle(character.element)}>
      <Portrait character={character} />
      <header className="coll-head">
        <img src={toImgUrl(character.icon)} alt="" />
        <div>
          <h2 ref={heading} tabIndex={-1}>
            {character.name}
          </h2>
          <p className="coll-dim" role="img" aria-label={`${character.rarity} stars`}>
            {'★'.repeat(character.rarity)}
          </p>
          {showcase && (
            <p className="coll-dim">{`Level ${showcase.level}, Eidolon ${showcase.rank}`}</p>
          )}
        </div>
      </header>
      <button type="button" className="coll-button coll-own" aria-pressed={owned} onClick={onToggleOwned}>
        Owned
      </button>
      {chips.length > 0 ? (
        <ul className="coll-chips">
          {chips.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      ) : (
        <p className="coll-missing">{MISSING}</p>
      )}
      {showcase && (
        <section className="coll-equip" aria-label="Your equipment">
          <EquipPanel character={showcase} recommended={build} relicLayout="table" embedded />
        </section>
      )}
      <BuildBlock character={character} build={build} buildState={buildState} />
      {build && <Teams build={build} characters={characters} ownedSet={ownedSet} />}
    </aside>
  )
}

export function CharacterDetail({ onOpen, ...panel }: DetailProps): React.JSX.Element {
  const { character, characters, ownedSet } = panel
  const shelf = useRef<HTMLUListElement>(null)
  // The shelf starts at the open character; later clicks on it must not move it.
  useEffect(() => {
    const card = shelf.current?.querySelector<HTMLElement>('[aria-current]')
    if (shelf.current && card) shelf.current.scrollTop = card.offsetTop - 10
  }, [])
  return (
    <article className="coll-detail">
      <ul className="coll-shelf" ref={shelf}>
        {characters.map((c) => (
          <li key={c.id}>
            <Card character={c} owned={ownedSet.has(c.id)} onOpen={onOpen} current={c.id === character.id} />
          </li>
        ))}
      </ul>
      <Panel key={character.id} {...panel} />
    </article>
  )
}
