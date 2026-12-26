import { useMemo } from 'react'
import {
  rollsWorth,
  type Bench,
  type BenchBuild,
  type BenchResult,
  type BenchTotal
} from '../../../shared/bench'
import { against, elementName, fieldName, share, statValue, TOTAL_NAMES, whole } from './benchNames'
import { Switch } from './Switch'

const ALWAYS: BenchTotal[] = ['hp', 'atk', 'def', 'spd', 'cr', 'cd']
const IF_ANY: BenchTotal[] = ['be', 'ehr', 'res']

/** What the build does, beside the choices. */
export function BenchResultCard({
  bench,
  b,
  now,
  than,
  side,
  onSide,
  onCopy
}: {
  bench: Bench
  b: BenchBuild
  now: BenchResult
  than: BenchResult
  side: 'a' | 'b'
  onSide: (side: 'a' | 'b') => void
  onCopy: () => void
}): React.JSX.Element {
  const [name, other] = side === 'a' ? ['A', 'B'] : ['B', 'A']
  const worth = useMemo(() => rollsWorth(bench, b).filter((w) => w.gain > 0.0005), [bench, b])
  const difference = against(now.perCycle, than.perCycle)
  const moves = now.moves.filter((m) => m.all > 0)
  const stats = [...ALWAYS, ...IF_ANY.filter((s) => now.fight[s] > 0.0005)]
  return (
    <aside className="bench-ticket" aria-label={`Result of build ${name}`}>
      <div className="bench-top">
        <p>Average damage in one cycle</p>
        <output>{moves.length > 0 ? whole(now.perCycle) : 'Not counted'}</output>
        <p>{difference ? `${difference} against build ${other}` : `Same as build ${other}`}</p>
      </div>
      <div className="bench-sides">
        <Switch
          label="Build shown"
          className="bench-switch"
          items={['Build A', 'Build B']}
          selected={side === 'a' ? 0 : 1}
          onSelect={(i) => onSide(i ? 'b' : 'a')}
        />
        <button type="button" onClick={onCopy}>
          Copy {name} to {other}
        </button>
      </div>
      {moves.length > 0 ? (
        <table>
          <caption>Damage to the main enemy</caption>
          <thead>
            <tr>
              <th scope="col">Move</th>
              <th scope="col">Critical</th>
              <th scope="col">Average</th>
            </tr>
          </thead>
          <tbody>
            {moves.map((m) => {
              const before = than.moves.find((o) => o.move.id === m.move.id)
              return (
                <tr key={m.move.id}>
                  <th scope="row">
                    {m.move.name}
                    <small>
                      {m.move.type} {before && against(m.main, before.main)}
                    </small>
                  </th>
                  <td>{whole(m.critical)}</td>
                  <td>
                    <b>{whole(m.main)}</b>
                  </td>
                </tr>
              )
            })}
            {now.weaknessBreak !== undefined && (
              <tr>
                <th scope="row">
                  Weakness Break
                  <small>Once, not in the total</small>
                </th>
                <td />
                <td>
                  <b>{whole(now.weaknessBreak)}</b>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      ) : (
        <p>
          The damage of this character follows a formula the game does not publish (Elation), or
          there is none: only the stats are shown.
        </p>
      )}
      <table>
        <caption>Stats</caption>
        <thead>
          <tr>
            <th scope="col">Stat</th>
            <th scope="col">In the menu</th>
            <th scope="col">In the fight</th>
          </tr>
        </thead>
        <tbody>
          {stats.map((s) => (
            <tr key={s}>
              <th scope="row">{TOTAL_NAMES[s]}</th>
              <td>{statValue(s, now.menu[s])}</td>
              <td>
                <b>{statValue(s, now.fight[s])}</b>
              </td>
            </tr>
          ))}
          <tr>
            <th scope="row">{elementName(bench.element)} DMG</th>
            <td>{statValue('dmg', now.menu.dmg)}</td>
            <td>
              <b>{statValue('dmg', now.fight.dmg)}</b>
            </td>
          </tr>
        </tbody>
      </table>
      {worth.length > 0 && (
        <div className="bench-worth">
          <h4>What one more substat roll gives</h4>
          <dl>
            {worth.map((w) => (
              <div key={w.field}>
                <dt>{fieldName(w.field)}</dt>
                <dd>
                  <i style={{ width: `${Math.max(3, (w.gain / worth[0].gain) * 100)}%` }} />
                  <span>+{share(w.gain)}</span>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </aside>
  )
}
