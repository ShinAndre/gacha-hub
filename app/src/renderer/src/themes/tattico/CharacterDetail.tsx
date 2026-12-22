import { useEffect, useRef } from 'react'
import type { Build, SourceState } from '../../../../shared/types'
import type { DetailProps } from '../types'
import type { TeamMember } from '../../../../shared/builds'
import { toImgUrl } from '../../../../shared/imgUrl'
import { elementName, pathName } from '../../../../shared/elements'
import { SourceBadge } from '../../components/SourceBadge'
import { BuildGate } from '../../components/BuildGate'
import { Switch } from '../../components/Switch'
import { Teams } from '../../components/Teams'
import { elementStyle, MISSING, useBuildVariant, usePortrait } from '../../components/themeHooks'
import { Loadout, Relics } from './Equipment'
import { Unit } from './Unit'

function Values({ items }: { items: string[] }): React.JSX.Element {
  if (items.length === 0) return <span className="tact-missing">{MISSING}</span>
  return (
    <ul>
      {items.map((s, i) => (
        <li key={`${s}-${i}`}>{s}</li>
      ))}
    </ul>
  )
}

function BuildContent({ build, buildState }: { build: Build; buildState: SourceState | null }): React.JSX.Element {
  const { variants, variant: v, selected, select } = useBuildVariant(build)
  const [cone, ...altCones] = v.weapons
  const mains = Object.entries(v.mainStats)
  const row = (label: string, value: React.ReactNode): React.JSX.Element => (
    <div key={label}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  )
  return (
    <section className="tact-box" aria-label="Recommended build">
      <h3>Recommended build</h3>
      {buildState && <SourceBadge source={buildState} sourceUpdated={build.sourceUpdated} />}
      <Switch
        className="tact-switch"
        label="Build variants"
        items={variants.map((x) => x.name)}
        selected={selected}
        onSelect={select}
      />
      <dl className="tact-rows">
        {row('Light cone', cone ? <b>{cone}</b> : <Values items={[]} />)}
        {altCones.length > 0 && row('Alternatives', <Values items={altCones} />)}
        {row('Relic sets', <Values items={v.sets} />)}
        {row('Ornament sets', <Values items={v.planars} />)}
        {mains.length === 0
          ? row('Main stats', <Values items={[]} />)
          : mains.map(([slot, stat]) => row(slot, <b>{stat}</b>))}
        {row('Substats', v.subStats.length > 0 ? v.subStats.join(' › ') : <Values items={[]} />)}
        {row('Trace priority', build.skillPriority ?? <Values items={[]} />)}
      </dl>
      {build.summary && <p className="tact-summary">{build.summary}</p>}
      <button type="button" className="tact-button" onClick={() => void window.hub.openExternal(build.sourceUrl)}>
        Open on {build.source}
      </button>
    </section>
  )
}

/** Personnel file: portrait, name, element chip, "Owned". */
function File({
  character: c,
  showcase,
  owned,
  onToggleOwned
}: Pick<DetailProps, 'character' | 'showcase' | 'owned' | 'onToggleOwned'>): React.JSX.Element {
  const { src, onError } = usePortrait(c)
  const heading = useRef<HTMLHeadingElement>(null)
  // Runs once per character (keyed). Keyboard users land on the name instead of tabbing through the roster;
  // the page starts from the top, also when the grid was scrolled down.
  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
    const main = heading.current?.closest('main')
    if (main) main.scrollTop = 0
  }, [])
  const facts = [c.path && pathName(c.path), showcase && `Level ${showcase.level}, Eidolon ${showcase.rank}`]
  return (
    <div className="tact-file">
      <img src={src} alt={`Portrait of ${c.name}`} onError={onError} />
      <div className="tact-tag">
        <h2 ref={heading} tabIndex={-1}>
          {c.name}
        </h2>
        <p className="tact-facts">
          {c.element && <span className="tact-el">{elementName(c.element)}</span>}
          {facts.filter(Boolean).map((f) => (
            <span key={f} className="tact-dim">
              {f}
            </span>
          ))}
          {!c.element && !c.path && <span className="tact-missing">{MISSING}</span>}
          <span className="tact-dim" role="img" aria-label={`${c.rarity} stars`}>
            {'★'.repeat(c.rarity)}
          </span>
        </p>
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

function Member({ name, character: c }: TeamMember): React.JSX.Element {
  if (!c) return <span>{name}</span>
  return <img src={toImgUrl(c.icon)} alt={c.name} title={c.name} style={elementStyle(c.element)} />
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
  ownedSet
}: Omit<DetailProps, 'onOpen'>): React.JSX.Element {
  return (
    <div className="tact-dossier" data-testid="dossier" style={elementStyle(character.element)}>
      <File character={character} showcase={showcase} owned={owned} onToggleOwned={onToggleOwned} />
      <div className="tact-mid">
        {showcase && <Loadout worn={showcase} build={build} />}
        <BuildGate character={character} build={build} buildState={buildState} classes={gateClasses}>
          {(b) => <BuildContent build={b} buildState={buildState} />}
        </BuildGate>
      </div>
      <div className="tact-side">
        {showcase && <Relics worn={showcase} />}
        {build && (
          <Teams build={build} characters={characters} ownedSet={ownedSet} classes={teamClasses} renderMember={Member} />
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
