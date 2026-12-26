import { useState } from 'react'
import type {
  FarmingGuide,
  GuidePage,
  GuideTopic,
  MaterialGuide,
  StageIndex
} from '../../../shared/guides'
import { isStale } from '../../../shared/freshness'
import { toImgUrl } from '../../../shared/imgUrl'
import { smoothly } from '../smoothly'
import { GuideIcon, signFor, type Sign } from './GuideIcon'

const TOPICS: { id: GuideTopic; label: string; sign: Sign }[] = [
  { id: 'premium', label: 'Currency for pulls', sign: 'gem' },
  { id: 'resources', label: 'Resources', sign: 'material' },
  { id: 'routine', label: 'Daily and weekly', sign: 'calendar' }
]

export function FarmingView({
  guide,
  materials,
  index,
  firstTopic,
  onTopic,
  onStage
}: {
  guide: FarmingGuide | null
  materials: MaterialGuide | null
  index: StageIndex | null
  firstTopic: () => GuideTopic
  onTopic: (t: GuideTopic) => void
  onStage: (id: string) => void
}): React.JSX.Element {
  const [topic, setTopic] = useState(firstTopic)
  const pages = guide?.pages.filter((p) => p.topic === topic) ?? []
  return (
    <>
      <div className="guide-switch" role="group" aria-label="Topic">
        {TOPICS.map((t) => (
          <button
            key={t.id}
            type="button"
            className="shell-button"
            aria-current={t.id === topic ? 'true' : undefined}
            onClick={() => {
              onTopic(t.id)
              smoothly(() => setTopic(t.id))
            }}
          >
            <GuideIcon sign={t.sign} />
            {t.label}
          </button>
        ))}
      </div>
      {!guide && !materials && <p>No guide available yet.</p>}
      {topic === 'resources' && materials && (
        <Materials materials={materials} index={index} onStage={onStage} />
      )}
      {guide &&
        pages.map((p, i) => (
          <Page
            key={p.url}
            page={p}
            source={p.source ?? guide.source}
            open={i === 0 && !materials}
          />
        ))}
    </>
  )
}

/** What the page is about; the sign of its title where there is no picture. */
function PagePicture({ page }: { page: GuidePage }): React.JSX.Element {
  const [failed, setFailed] = useState(false)
  return (
    <span className="guide-picture">
      {page.picture && !failed ? (
        <img src={toImgUrl(page.picture)} alt="" onError={() => setFailed(true)} />
      ) : (
        <GuideIcon sign={signFor(page.title)} />
      )}
    </span>
  )
}

function Page({
  page,
  source,
  open
}: {
  page: GuidePage
  source: string
  open: boolean
}): React.JSX.Element {
  const updated = page.sourceUpdated
  const day = (iso: string): string =>
    new Date(iso).toLocaleDateString('en-GB', { timeZone: 'UTC' })
  return (
    <details className="guide-card" open={open}>
      <summary>
        <PagePicture page={page} />
        <h2>{page.title}</h2>
        <small className="guide-dim">
          {updated
            ? `Updated ${day(updated)}`
            : page.readAt
              ? `Read on ${day(page.readAt)}`
              : page.sections.length > 0 && 'No date on the page'}
        </small>
        {isStale(updated, new Date().toISOString()) && (
          <strong className="source-stale">Possibly outdated</strong>
        )}
      </summary>
      {page.sections.length === 0 && <p>This page could not be read. Open it on {source}.</p>}
      {page.sections.map((s, i) => {
        const Title = s.level === 2 ? 'h3' : 'h4'
        return (
          <section key={i} className="guide-section">
            <Title>
              <GuideIcon sign={signFor(s.title)} />
              {s.title}
            </Title>
            {s.text && <p>{s.text}</p>}
            {s.list && (
              <ul>
                {s.list.map((item, k) => (
                  <li key={k}>{item}</li>
                ))}
              </ul>
            )}
            {s.tables?.map((t, k) => (
              <div key={k} className="guide-table">
                <table>
                  {t.head.length > 0 && (
                    <thead>
                      <tr>
                        {t.head.map((h, n) => (
                          <th key={n} scope="col">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                  )}
                  <tbody>
                    {t.rows.map((row, r) => (
                      <tr key={r}>
                        {row.map((cell, n) => (
                          <td key={n}>{cell}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </section>
        )
      })}
      <button
        type="button"
        className="shell-button"
        onClick={() => void window.hub.openExternal(page.url)}
      >
        Open the whole page on {source}
      </button>
    </details>
  )
}

function Materials({
  materials,
  index,
  onStage
}: {
  materials: MaterialGuide
  index: StageIndex | null
  onStage: (id: string) => void
}): React.JSX.Element {
  const [text, setText] = useState('')
  const known = new Set(index?.groups.flatMap((g) => g.stages.map((s) => s.id)))
  const items = materials.items
    .map((m) => ({ ...m, name: index?.items[m.id]?.name ?? m.name }))
    .filter((m) => m.name.toLowerCase().includes(text.trim().toLowerCase()))
  const tiers = [...new Set(items.map((m) => m.tier))].sort((a, b) => b - a)
  return (
    <section className="guide-card guide-materials">
      <h2>Best stages for materials</h2>
      <p className="guide-dim">
        From the drops players reported on the global server, only in stages open now. The number is
        the sanity spent for one item, not counting what else drops. Higher tiers can also be made
        in the Workshop.
      </p>
      <div className="search">
        <input
          type="search"
          aria-label="Search materials"
          placeholder="Search materials"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <p role="status">{items.length === 0 ? `No material matches “${text.trim()}”.` : ''}</p>
      </div>
      {tiers.map((tier) => (
        <section key={tier}>
          <h3>Tier {tier}</h3>
          <ul className="material-list">
            {items
              .filter((m) => m.tier === tier)
              .map((m) => (
                <li key={m.id}>
                  {index?.items[m.id] ? (
                    <img src={toImgUrl(index.items[m.id].icon)} alt="" loading="lazy" />
                  ) : (
                    <span />
                  )}
                  <strong>{m.name}</strong>
                  <span className="material-stages">
                    {m.stages.map((s, i) => {
                      const cost = `${(s.sanity / s.rate).toFixed(1)}`
                      const about = `${s.code}: ${cost} sanity each, ${s.runs.toLocaleString('en-GB')} runs reported`
                      const label = (
                        <>
                          <b>{s.code}</b> {cost}
                        </>
                      )
                      return known.has(s.stageId) ? (
                        <button
                          key={s.stageId}
                          type="button"
                          className={`shell-button${i === 0 ? ' primary' : ''}`}
                          title={about}
                          aria-label={about}
                          onClick={() => onStage(s.stageId)}
                        >
                          {label}
                        </button>
                      ) : (
                        <span key={s.stageId} title={about}>
                          {label}
                        </span>
                      )
                    })}
                  </span>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </section>
  )
}
