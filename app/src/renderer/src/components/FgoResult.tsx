import { useMemo } from 'react'
import {
  pointsWorth,
  type FgoBench,
  type FgoBuild,
  type FgoResult
} from '../../../shared/fgo-bench'
import { against, share, whole } from './benchNames'
import { CARD_NAMES, TEAM_NAMES } from './fgoNames'
import { Switch } from './Switch'

const SUMS: [keyof FgoResult['sums'], string][] = [
  ['atk', 'ATK up'],
  ['buster', 'Buster up'],
  ['arts', 'Arts up'],
  ['quick', 'Quick up'],
  ['np', 'NP damage up'],
  ['crit', 'Critical damage up'],
  ['power', 'Special damage up'],
  ['special', 'Final damage up'],
  ['gain', 'NP gain up'],
  ['def', 'Enemy DEF down']
]

/** What the turn does, beside the choices. */
export function FgoResultCard({
  bench,
  b,
  now,
  than,
  side,
  onSide,
  onCopy
}: {
  bench: FgoBench
  b: FgoBuild
  now: FgoResult
  than: FgoResult
  side: 'a' | 'b'
  onSide: (side: 'a' | 'b') => void
  onCopy: () => void
}): React.JSX.Element {
  const [name, other] = side === 'a' ? ['A', 'B'] : ['B', 'A']
  const worth = useMemo(() => pointsWorth(bench, b).filter((w) => w.gain > 0.0005), [bench, b])
  const difference = against(now.total, than.total)
  const sums = SUMS.filter(([k]) => Math.abs(now.sums[k]) > 0.0005)
  return (
    <aside className="bench-ticket" aria-label={`Result of build ${name}`}>
      <div className="bench-top">
        <p>Average damage in the turn</p>
        <output>{whole(now.total)}</output>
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
      <table>
        <caption>Damage to the main enemy</caption>
        <thead>
          <tr>
            <th scope="col">Card</th>
            <th scope="col">Lowest</th>
            <th scope="col">Average</th>
          </tr>
        </thead>
        <tbody>
          {now.hits.map((h) => {
            const before = than.hits.find((o) => o.key === h.key && o.play === h.play)
            return (
              <tr key={h.key}>
                <th scope="row">
                  {h.play === 'np' ? `Noble Phantasm (${CARD_NAMES[h.card]})` : CARD_NAMES[h.card]}
                  <small>
                    {h.average === 0 && 'Deals no damage'}
                    {h.critical > h.average && `Critical ${whole(h.critical)} `}
                    {before && against(h.average, before.average)}
                  </small>
                </th>
                <td>{whole(h.low)}</td>
                <td>
                  <b>{whole(h.average)}</b>
                </td>
              </tr>
            )
          })}
          {now.all > now.total && (
            <tr>
              <th scope="row">
                All {b.enemies} enemies
                <small>The Noble Phantasm hits each of them</small>
              </th>
              <td />
              <td>
                <b>{whole(now.all)}</b>
              </td>
            </tr>
          )}
        </tbody>
      </table>
      <table>
        <caption>NP gauge</caption>
        <tbody>
          <tr>
            <th scope="row">Charged before the turn</th>
            <td>
              <b>{share(now.gaugeBefore)}</b>
            </td>
          </tr>
          {now.hits.map((h) => (
            <tr key={h.key}>
              <th scope="row">{h.play === 'np' ? 'Noble Phantasm' : CARD_NAMES[h.card]}</th>
              <td>+{share(h.gain)}</td>
            </tr>
          ))}
          <tr>
            <th scope="row">
              After the turn
              <small>Without overkill</small>
            </th>
            <td>
              <b>{share(now.gaugeAfter)}</b>
            </td>
          </tr>
        </tbody>
      </table>
      <table>
        <caption>Stats</caption>
        <tbody>
          <tr>
            <th scope="row">ATK</th>
            <td>
              <b>{whole(now.atk)}</b>
            </td>
          </tr>
          <tr>
            <th scope="row">HP</th>
            <td>
              <b>{whole(now.hp)}</b>
            </td>
          </tr>
          {sums.map(([k, label]) => (
            <tr key={k}>
              <th scope="row">{label}</th>
              <td>{share(now.sums[k])}</td>
            </tr>
          ))}
          {now.sums.flat !== 0 && (
            <tr>
              <th scope="row">Damage plus</th>
              <td>{whole(now.sums.flat)}</td>
            </tr>
          )}
        </tbody>
      </table>
      {worth.length > 0 && (
        <div className="bench-worth">
          <h4>What 10% more of each gives</h4>
          <dl>
            {worth.map((w) => (
              <div key={w.team}>
                <dt>{TEAM_NAMES[w.team]}</dt>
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
