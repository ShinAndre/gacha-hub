import { useEffect, useRef } from 'react'
import type { Build, Character, SourceState } from '../../../../shared/types'
import type { DetailProps } from '../types'
import { buildFields } from '../../../../shared/builds'
import { Picture } from '../../components/Picture'
import { SourceBadge } from '../../components/SourceBadge'
import { EquipPanel } from '../../components/EquipPanel'
import { BuildGate } from '../../components/BuildGate'
import { Switch } from '../../components/Switch'
import { MemberIcon, Teams } from '../../components/Teams'
import { RankedNames } from '../../components/TierView'
import {
  characterTraits,
  elementStyle,
  MISSING,
  useBuildVariant,
  usePortrait
} from '../../components/themeHooks'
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
  return <img className="coll-portrait" {...usePortrait(character)} />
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
    <section aria-label="Recommended build">
      <h3>Recommended build</h3>
      {buildState && <SourceBadge source={buildState} sourceUpdated={build.sourceUpdated} />}
      <Switch
        className="coll-switch"
        label="Build variants"
        items={variants.map((x) => x.name)}
        selected={selected}
        onSelect={select}
      />
      {fields ? (
        <table className="coll-table" aria-label="Recommended equipment">
          <tbody>
            {fields.map((f) => (
              <tr key={f.label}>
                <th scope="row">{f.label}</th>
                <td>
                  <Values items={f.values} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <>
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
        </>
      )}
      {build.summary && <p className="coll-rec">{build.summary}</p>}
      <button
        type="button"
        className="coll-button"
        onClick={() => void window.hub.openExternal(build.sourceUrl)}
      >
        Open on {build.source}
      </button>
    </section>
  )
}

const gateClasses = { loading: 'coll-dim', missing: 'coll-rec', button: 'coll-button' }
const teamClasses = {
  missing: 'coll-missing',
  list: 'coll-teams',
  roster: 'coll-roster',
  ok: 'coll-ok',
  warn: 'coll-warn'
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
  ownedSet,
  rankedAs
}: Omit<DetailProps, 'onOpen'>): React.JSX.Element {
  const chips = [
    ...characterTraits(character),
    ...(showcase?.sets ?? []).map((s) => `${s.name} (${s.num})`)
  ]
  const heading = useRef<HTMLHeadingElement>(null)
  // Runs once per character (keyed): keyboard users land here instead of tabbing through the shelf.
  useEffect(() => heading.current?.focus(), [])
  return (
    <aside
      className="coll-panel"
      aria-label={character.name}
      style={elementStyle(character.element)}
    >
      <Portrait character={character} />
      <header className="coll-head">
        <Picture url={character.icon} shape="face" alt="" />
        <div>
          <h2 ref={heading} tabIndex={-1}>
            {character.name}
          </h2>
          {character.rarity > 0 && (
            <p className="coll-dim" role="img" aria-label={`${character.rarity} stars`}>
              {'★'.repeat(character.rarity)}
            </p>
          )}
          {showcase && (
            <p className="coll-dim">{`Level ${showcase.level}, Eidolon ${showcase.rank}`}</p>
          )}
        </div>
      </header>
      <button
        type="button"
        className="coll-button coll-own"
        aria-pressed={owned}
        onClick={onToggleOwned}
      >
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
      <RankedNames rankedAs={rankedAs} />
      {showcase && (
        <section className="coll-equip" aria-label="Your equipment">
          <EquipPanel character={showcase} recommended={build} relicLayout="table" embedded />
        </section>
      )}
      <BuildGate character={character} build={build} buildState={buildState} classes={gateClasses}>
        {(b) => <BuildContent build={b} buildState={buildState} />}
      </BuildGate>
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
            <Card
              character={c}
              owned={ownedSet.has(c.id)}
              onOpen={onOpen}
              current={c.id === character.id}
            />
          </li>
        ))}
      </ul>
      <Panel key={character.id} {...panel} />
    </article>
  )
}
