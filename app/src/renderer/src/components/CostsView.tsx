import { useState } from 'react'
import { totalOf, type CostItem, type Costs } from '../../../shared/costs'
import { toImgUrl } from '../../../shared/imgUrl'
import type { SourceState } from '../../../shared/types'
import { SourceBadge } from './SourceBadge'
import './costs.css'

const amount = (n: number): string => n.toLocaleString('en-US')

/** What it takes to max the open character, under its page in every theme. Remount (key) per character. */
export function CostsView({
  costs,
  state
}: {
  costs: Costs | null
  state: SourceState | null
}): React.JSX.Element | null {
  if (state?.errorCode === 'disabled') return null
  return (
    <section className="costs" aria-labelledby="costs-heading">
      <h3 id="costs-heading">Resources to max</h3>
      {costs ? (
        <CostsFound costs={costs} state={state} />
      ) : (
        <p role="status">
          {!state
            ? 'Adding up the resources…'
            : state.errorCode === 'not-found'
              ? 'The sources do not have the costs of this character yet.'
              : 'The costs could not be read. They are asked for again at the next refresh.'}
        </p>
      )}
    </section>
  )
}

function CostsFound({
  costs,
  state
}: {
  costs: Costs
  state: SourceState | null
}): React.JSX.Element {
  const counted = costs.parts.filter((p) => !p.copies)
  const copies = costs.parts.filter((p) => p.copies)
  const total = totalOf(costs)
  return (
    <>
      <p className="costs-goal">
        {costs.parts.length === 0
          ? `To: ${costs.goal}.`
          : total.length > 0
            ? `From level 1 to: ${costs.goal}. Weapons and gear that others can wear are not counted.`
            : 'The source lists only what is paid with copies of the character.'}
      </p>
      {total.length > 0 && <Items items={total} large />}
      {counted.length > 1 && (
        <details className="costs-parts">
          <summary>What each part takes</summary>
          <div>
            {counted.map((p, i) => (
              <section key={i}>
                <h4>{p.name}</h4>
                <Items items={p.items} />
              </section>
            ))}
          </div>
        </details>
      )}
      {copies.map((p, i) => (
        <section key={i} className="costs-copies">
          <h4>{p.name}</h4>
          <p>Paid with copies of the character, apart from the total.</p>
          <Items items={p.items} />
        </section>
      ))}
      {costs.notes.map((n) => (
        <p key={n} className="costs-note">
          {n}
        </p>
      ))}
      <div className="costs-sources">
        {state && <SourceBadge source={state} />}
        {costs.sources.map((s, i) => (
          <button key={s.url} type="button" onClick={() => void window.hub.openExternal(s.url)}>
            Open on {s.label}
            {costs.sources.findIndex((o) => o.label === s.label) < i ? ' (levels)' : ''}
          </button>
        ))}
      </div>
    </>
  )
}

function Items({ items, large }: { items: CostItem[]; large?: true }): React.JSX.Element {
  return (
    <ul className={large ? 'costs-items costs-total' : 'costs-items'}>
      {items.map((i) => (
        <li key={i.name}>
          <ItemIcon url={i.icon} />
          <span>{i.name}</span>
          <b>{amount(i.count)}</b>
        </li>
      ))}
    </ul>
  )
}

/** Not every source has pictures that can be shown: then there is only the name. */
function ItemIcon({ url }: { url?: string }): React.JSX.Element | null {
  const [failed, setFailed] = useState(false)
  if (!url || failed) return null
  return <img src={toImgUrl(url)} alt="" loading="lazy" onError={() => setFailed(true)} />
}
