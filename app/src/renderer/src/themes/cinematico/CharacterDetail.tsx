import { Fragment } from 'react'
import type { Build, Character, SourceState } from '../../../../shared/types'
import type { DetailProps } from '../types'
import { Picture } from '../../components/Picture'
import { buildFields, type TeamMember } from '../../../../shared/builds'
import { SourceBadge } from '../../components/SourceBadge'
import { EquipPanel } from '../../components/EquipPanel'
import { BuildGate } from '../../components/BuildGate'
import { Switch } from '../../components/Switch'
import { Teams } from '../../components/Teams'
import { RankedNames } from '../../components/TierView'
import {
  characterTraits,
  elementStyle,
  MISSING,
  useBuildVariant,
  useOpenedHeading,
  usePortrait
} from '../../components/themeHooks'

function Chips({ items }: { items: string[] }): React.JSX.Element {
  if (items.length === 0) return <p className="cine-missing">{MISSING}</p>
  return (
    <ul className="cine-chips">
      {items.map((s, i) => (
        <li key={`${s}-${i}`}>{s}</li>
      ))}
    </ul>
  )
}

function Portrait({ character }: { character: Character }): React.JSX.Element {
  return <img className="cine-art" {...usePortrait(character)} />
}

function BuildContent({
  build,
  buildState
}: {
  build: Build
  buildState: SourceState | null
}): React.JSX.Element {
  const { variants, variant: v, selected, select } = useBuildVariant(build)
  const fields = buildFields(build, v)
  const [cone, ...altCones] = v.weapons
  const mains = Object.entries(v.mainStats)
  return (
    <section className="cine-build" aria-label="Recommended build">
      <header className="cine-section-head">
        <h3>Recommended build</h3>
        {buildState && <SourceBadge source={buildState} sourceUpdated={build.sourceUpdated} />}
      </header>
      <Switch
        className="cine-switch"
        label="Build variants"
        items={variants.map((x) => x.name)}
        selected={selected}
        onSelect={select}
      />
      {fields ? (
        fields.map((f) => (
          <Fragment key={f.label}>
            <span className="cine-label">{f.label}</span>
            <Chips items={f.values} />
          </Fragment>
        ))
      ) : (
        <>
          <div className="cine-lc">
            <span className="cine-label">Light cone</span>
            {cone ? (
              <>
                <b>{cone}</b>
                {altCones.length > 0 && (
                  <>
                    <span className="cine-label">Alternatives</span>
                    <Chips items={altCones} />
                  </>
                )}
              </>
            ) : (
              <p className="cine-missing">{MISSING}</p>
            )}
          </div>
          <span className="cine-label">Relic sets</span>
          <Chips items={v.sets} />
          <span className="cine-label">Ornament sets</span>
          <Chips items={v.planars} />
          <span className="cine-label">Main stats</span>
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
            <span className="cine-label">Substats</span>{' '}
            {v.subStats.length ? v.subStats.join(' › ') : MISSING}
          </p>
          <p className="cine-rec">
            <span className="cine-label">Trace priority</span> {build.skillPriority ?? MISSING}
          </p>
        </>
      )}
      {build.summary && <p className="cine-rec">{build.summary}</p>}
      <button
        type="button"
        className="cine-link"
        onClick={() => void window.hub.openExternal(build.sourceUrl)}
      >
        Open on {build.source}
      </button>
    </section>
  )
}

const gateClasses = {
  loading: 'cine-dim',
  missing: 'cine-build-missing',
  reason: 'cine-dim',
  button: 'cine-link'
}
const teamClasses = {
  section: 'cine-teams',
  missing: 'cine-missing',
  team: 'cine-team cine-glass',
  roster: 'cine-roster',
  ok: 'cine-ok',
  warn: 'cine-warn'
}

function Member({ name, character: c }: TeamMember): React.JSX.Element {
  if (c) return <Picture url={c.icon} shape="face" alt={c.name} title={c.name} />
  return (
    <span className="cine-unmatched" title={name}>
      {name}
    </span>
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
  ownedSet,
  rankedAs
}: DetailProps): React.JSX.Element {
  const sub = characterTraits(character)
  const heading = useOpenedHeading()
  return (
    <article className="cine-detail" style={elementStyle(character.element)}>
      <div className="cine-stage" aria-hidden="true" />
      <Portrait key={character.id} character={character} />
      <div className="cine-info">
        {character.rarity > 0 && (
          <p className="cine-stars" aria-label={`${character.rarity} stars`}>
            {'★'.repeat(character.rarity)}
          </p>
        )}
        <h2 ref={heading} tabIndex={-1} className="cine-name">
          {character.name}
        </h2>
        <p className="cine-sub">{sub.length ? sub.join(', ') : MISSING}</p>
        <RankedNames rankedAs={rankedAs} />
        <button type="button" className="cine-own" aria-pressed={owned} onClick={onToggleOwned}>
          Owned
        </button>
        <BuildGate
          character={character}
          build={build}
          buildState={buildState}
          titleTag="p"
          classes={gateClasses}
        >
          {(b) => <BuildContent key={character.id} build={b} buildState={buildState} />}
        </BuildGate>
        {build && (
          <Teams
            build={build}
            buildState={buildState}
            characters={characters}
            ownedSet={ownedSet}
            classes={teamClasses}
            renderMember={Member}
          />
        )}
      </div>
      {showcase && (
        <section className="cine-equip cine-glass" aria-label="Your equipment">
          <EquipPanel key={character.id} character={showcase} recommended={build} />
        </section>
      )}
    </article>
  )
}
