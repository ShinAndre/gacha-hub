import { useState, type CSSProperties } from 'react'
import type { Build, Character, SourceState } from '../../../../shared/types'
import type { DetailProps } from '../types'
import { toImgUrl } from '../../../../shared/imgUrl'
import { portraitUrl } from '../../../../shared/portrait'
import { elementColor, elementName, onElementColor, pathName } from '../../../../shared/elements'
import { buildErrorMessage } from '../../../../shared/sourceErrors'
import { buildVariants, teamMembers } from '../../../../shared/builds'
import { BUILD_INDEX_URL } from '../../../../shared/sources'
import { SourceBadge } from '../../components/SourceBadge'
import { EquipPanel } from '../../components/EquipPanel'

const MISSING = 'non indicato dalla fonte'

function Chips({ items }: { items: string[] }): React.JSX.Element {
  if (items.length === 0) return <p className="cine-missing">{MISSING}</p>
  return (
    <ul className="cine-chips">
      {items.map((s) => (
        <li key={s}>{s}</li>
      ))}
    </ul>
  )
}

function Portrait({ character }: { character: Character }): React.JSX.Element {
  const [failed, setFailed] = useState(false)
  const src = failed ? character.art : portraitUrl(character)
  return (
    <img
      className="cine-art"
      src={toImgUrl(src)}
      alt={`Ritratto di ${character.name}`}
      onError={() => setFailed(true)}
    />
  )
}

function BuildBlock({ character, build, buildState }: { character: Character; build: Build | null; buildState: SourceState | null }): React.JSX.Element {
  const [sel, setSel] = useState(0)
  if (!build) {
    if (!buildState) return <p className="cine-dim">Caricamento della build…</p>
    const url = BUILD_INDEX_URL[character.game]
    return (
      <div className="cine-build-missing">
        <p>Build non disponibile</p>
        <p className="cine-dim" title={buildState.error}>
          {buildErrorMessage(buildState.error)}
        </p>
        {url && (
          <button type="button" className="cine-link" onClick={() => void window.hub.openExternal(url)}>
            Apri la fonte ({buildState.label})
          </button>
        )}
      </div>
    )
  }
  const variants = buildVariants(build)
  const v = variants[Math.min(sel, variants.length - 1)]
  const [cone, ...altCones] = v.weapons
  const mains = Object.entries(v.mainStats)
  return (
    <section className="cine-build" aria-label="Build consigliata">
      <header className="cine-section-head">
        <h3>Build consigliata</h3>
        {buildState && <SourceBadge source={buildState} sourceUpdated={build.sourceUpdated} />}
      </header>
      {variants.length > 1 && (
        <div className="cine-switch" role="group" aria-label="Varianti della build">
          {variants.map((x, i) => (
            <button key={`${x.name}-${i}`} type="button" aria-pressed={i === sel} onClick={() => setSel(i)}>
              {x.name}
            </button>
          ))}
        </div>
      )}
      <div className="cine-lc">
        <span className="cine-label">Cono di luce</span>
        {cone ? (
          <>
            <b>{cone}</b>
            {altCones.length > 0 && (
              <>
                <span className="cine-label">Alternative</span>
                <Chips items={altCones} />
              </>
            )}
          </>
        ) : (
          <p className="cine-missing">{MISSING}</p>
        )}
      </div>
      <span className="cine-label">Set reliquie</span>
      <Chips items={v.sets} />
      <span className="cine-label">Set ornamenti</span>
      <Chips items={v.planars} />
      <span className="cine-label">Statistiche principali</span>
      {mains.length === 0 ? (
        <p className="cine-missing">{MISSING}</p>
      ) : (
        <dl className="cine-stats">
          {mains.map(([slot, val]) => (
            <div className="cine-stat" key={slot}>
              <dt>{slot}</dt>
              <dd>{val}</dd>
            </div>
          ))}
        </dl>
      )}
      <p className="cine-rec">
        <span className="cine-label">Sottostatistiche</span> {v.subStats.length ? v.subStats.join(' › ') : MISSING}
      </p>
      <p className="cine-rec">
        <span className="cine-label">Priorità tracce</span> {build.skillPriority ?? MISSING}
      </p>
      {build.summary && <p className="cine-rec">{build.summary}</p>}
      <button type="button" className="cine-link" onClick={() => void window.hub.openExternal(build.sourceUrl)}>
        Apri su {build.source}
      </button>
    </section>
  )
}

function Teams({ build, characters, ownedSet }: { build: Build; characters: Character[]; ownedSet: Set<string> }): React.JSX.Element {
  return (
    <section className="cine-teams" aria-label="Team consigliati">
      <h3>Team consigliati</h3>
      {build.teams.length === 0 ? (
        <p className="cine-missing">{MISSING}</p>
      ) : (
        <ul>
          {build.teams.map((t, ti) => {
            const members = teamMembers(t.members, characters, ownedSet)
            const missing = members.filter((m) => !m.owned).map((m) => m.character?.name ?? m.name)
            return (
              <li key={`${t.name}-${ti}`} className="cine-team cine-glass">
                <b>{t.name}</b>
                <ul className="cine-roster">
                  {members.map((m, i) => (
                    <li key={`${m.name}-${i}`} className={m.owned ? '' : 'not-owned'}>
                      {m.character ? (
                        <img src={toImgUrl(m.character.icon)} alt={m.character.name} title={m.character.name} />
                      ) : (
                        <span className="cine-unmatched" title={m.name}>
                          {m.name}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
                {missing.length === 0 ? (
                  <p className="cine-ok">Puoi formarlo</p>
                ) : (
                  <p className="cine-warn">{`Ti mancano: ${missing.join(', ')}`}</p>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

export function CharacterDetail({
  character,
  build,
  buildState,
  owned,
  onToggleOwned,
  showcase,
  characters,
  ownedSet
}: DetailProps): React.JSX.Element {
  const style = { '--el': elementColor(character.element), '--on-el': onElementColor(character.element) } as CSSProperties
  const sub = [character.path ? pathName(character.path) : null, character.element ? elementName(character.element) : null].filter(Boolean)
  return (
    <article className="cine-detail" style={style}>
      <div className="cine-stage" aria-hidden="true" />
      <Portrait key={character.id} character={character} />
      <div className="cine-info">
        <p className="cine-stars" aria-label={`${character.rarity} stelle`}>
          {'★'.repeat(character.rarity)}
        </p>
        <h2 className="cine-name">{character.name}</h2>
        <p className="cine-sub">{sub.length ? sub.join(', ') : MISSING}</p>
        <button type="button" className="cine-own" aria-pressed={owned} onClick={onToggleOwned}>
          Posseduto
        </button>
        <BuildBlock key={character.id} character={character} build={build} buildState={buildState} />
        {build && <Teams build={build} characters={characters} ownedSet={ownedSet} />}
      </div>
      {showcase && (
        <section className="cine-equip cine-glass" aria-label="Il tuo equipaggiamento">
          <EquipPanel character={showcase} recommended={build} />
        </section>
      )}
    </article>
  )
}
