import { useEffect, useRef } from 'react'
import type { DetailProps } from '../types'
import { elementName, pathName } from '../../../../shared/elements'
import { BuildGate } from '../../components/BuildGate'
import { RecommendedBuild } from '../../components/RecommendedBuild'
import { MemberIcon, Teams } from '../../components/Teams'
import { RankedNames } from '../../components/TierView'
import { elementStyle, MISSING, useOpenedHeading, usePortrait } from '../../components/themeHooks'
import { Loadout, Relics } from './Equipment'
import { Unit } from './Unit'

const buildClasses = {
  section: 'tact-box',
  switch: 'tact-switch',
  rows: 'tact-rows',
  missing: 'tact-missing',
  summary: 'tact-summary',
  button: 'tact-button'
}

/** Personnel file: portrait, name, element chip, "Owned". */
function File({
  character: c,
  showcase,
  owned,
  onToggleOwned,
  rankedAs
}: Pick<
  DetailProps,
  'character' | 'showcase' | 'owned' | 'onToggleOwned' | 'rankedAs'
>): React.JSX.Element {
  const portrait = usePortrait(c)
  const heading = useOpenedHeading()
  const facts = [
    c.path && pathName(c.path, c.game),
    showcase && `Level ${showcase.level}, Eidolon ${showcase.rank}`
  ]
  return (
    <div className="tact-file">
      <img {...portrait} />
      <div className="tact-tag">
        <h2 ref={heading} tabIndex={-1}>
          {c.name}
        </h2>
        <p className="tact-facts">
          {c.element && <span className="tact-el">{elementName(c.element, c.game)}</span>}
          {facts.filter(Boolean).map((f) => (
            <span key={f} className="tact-dim">
              {f}
            </span>
          ))}
          {!c.element && !c.path && (
            <span className="tact-missing">
              {'Element and role '}
              {MISSING}
            </span>
          )}
          {c.rarity > 0 && (
            <span className="tact-dim" role="img" aria-label={`${c.rarity} stars`}>
              {'★'.repeat(c.rarity)}
            </span>
          )}
        </p>
        <RankedNames rankedAs={rankedAs} />
        <button type="button" className="tact-button" aria-pressed={owned} onClick={onToggleOwned}>
          Owned
        </button>
      </div>
    </div>
  )
}

const gateClasses = {
  loading: 'tact-box tact-dim',
  missing: 'tact-box tact-build-missing',
  reason: 'tact-dim',
  button: 'tact-button'
}
const teamClasses = {
  section: 'tact-box',
  missing: 'tact-missing',
  list: 'tact-teams',
  roster: 'tact-roster',
  ok: 'tact-ok',
  warn: 'tact-warn'
}

/** Remount (key) per character: selections, portrait fallback and focus start over. */
function Dossier({
  character,
  build,
  buildState,
  owned,
  onToggleOwned,
  showcase,
  characters,
  ownedSet,
  rankedAs
}: Omit<DetailProps, 'onOpen'>): React.JSX.Element {
  return (
    <div className="tact-dossier" data-testid="dossier" style={elementStyle(character.element)}>
      <File
        character={character}
        showcase={showcase}
        owned={owned}
        onToggleOwned={onToggleOwned}
        rankedAs={rankedAs}
      />
      <div className="tact-mid">
        {showcase && <Loadout worn={showcase} build={build} />}
        <BuildGate
          character={character}
          build={build}
          buildState={buildState}
          classes={gateClasses}
        >
          {(b) => <RecommendedBuild build={b} buildState={buildState} classes={buildClasses} />}
        </BuildGate>
      </div>
      <div className="tact-side">
        {showcase && <Relics worn={showcase} />}
        {build && (
          <Teams
            build={build}
            buildState={buildState}
            characters={characters}
            ownedSet={ownedSet}
            classes={teamClasses}
            renderMember={MemberIcon}
          />
        )}
      </div>
    </div>
  )
}

export function CharacterDetail({ onOpen, ...dossier }: DetailProps): React.JSX.Element {
  const { character, characters, ownedSet } = dossier
  const roster = useRef<HTMLUListElement>(null)
  // The roster starts at the open character; later clicks on it must not move it.
  useEffect(() => {
    const unit = roster.current?.querySelector<HTMLElement>('[aria-current]')
    if (roster.current && unit) roster.current.scrollLeft = unit.offsetLeft
  }, [])
  return (
    <article className="tact-detail">
      <ul className="tact-roster-strip" ref={roster}>
        {characters.map((c) => (
          <li key={c.id}>
            <Unit
              character={c}
              size="strip"
              owned={ownedSet.has(c.id)}
              onOpen={onOpen}
              current={c.id === character.id}
            />
          </li>
        ))}
      </ul>
      <Dossier key={character.id} {...dossier} />
    </article>
  )
}
