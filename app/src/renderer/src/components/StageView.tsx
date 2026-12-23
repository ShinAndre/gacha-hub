import { useEffect, useRef, useState } from 'react'
import {
  stageAdvice,
  statsOf,
  type DropKind,
  type Squad,
  type SquadStep,
  type SquadUnit,
  type Stage,
  type StageDetail,
  type StageGroup,
  type StageIndex
} from '../../../shared/guides'
import type { Character, SourceState } from '../../../shared/types'
import { toImgUrl } from '../../../shared/imgUrl'
import { Picture } from './Picture'
import { SourceBadge } from './SourceBadge'

const TILES: Record<string, { name: string; look: string }> = {
  S: { name: 'Enemy entrance', look: 'start' },
  F: { name: 'Entrance of flying enemies', look: 'start' },
  E: { name: 'Objective to defend', look: 'end' },
  h: { name: 'High ground, for ranged operators', look: 'high' },
  l: { name: 'Ground, for melee operators', look: 'low' },
  H: { name: 'High ground, no operators', look: 'high-closed' },
  L: { name: 'Ground, no operators', look: 'low-closed' },
  O: { name: 'Hole', look: 'hole' },
  X: { name: 'Closed', look: 'closed' }
}
const LEGEND = ['S', 'E', 'h', 'l', 'L', 'O']
const DROPS: { kind: DropKind; label: string }[] = [
  { kind: 'first', label: 'First clear' },
  { kind: 'regular', label: 'Regular' },
  { kind: 'special', label: 'Special' },
  { kind: 'extra', label: 'Extra' }
]

/** "D5": column and row as written around the map. */
const tileName = ([x, y]: [number, number]): string => `${String.fromCharCode(65 + x)}${y + 1}`

type Answer<T> = { state: SourceState; data: T | null }

/** Asks once for what `key` stands for; null while it is on the way. */
function useAnswer<T>(key: string | null, ask: () => Promise<Answer<T>>): Answer<T> | null {
  const [answer, setAnswer] = useState<{ key: string; value: Answer<T> } | null>(null)
  const latest = useRef(ask)
  useEffect(() => {
    latest.current = ask
  })
  useEffect(() => {
    if (!key) return
    let alive = true
    latest.current().then(
      (value) => {
        if (alive) setAnswer({ key, value })
      },
      (e) => {
        console.error(`${key} not read`, e)
        const state: SourceState = {
          providerId: key,
          kind: 'stages',
          label: 'Stage',
          state: 'error',
          error: String(e)
        }
        if (alive) setAnswer({ key, value: { state, data: null } })
      }
    )
    return () => {
      alive = false
    }
  }, [key])
  return answer?.key === key ? answer.value : null
}

export function StageView({
  index,
  group,
  stageId,
  characters,
  owned,
  onOpen,
  onBack
}: {
  index: StageIndex
  group: StageGroup
  stageId: string
  characters: Character[]
  owned: Set<string>
  onOpen: (id: string) => void
  onBack: () => void
}): React.JSX.Element | null {
  const stage = group.stages.find((s) => s.id === stageId)
  const level = useAnswer<StageDetail>(`stage ${stageId}`, () => window.hub.getStage(stageId))
  const squads = useAnswer<Squad[]>(`squads ${stageId}`, () => window.hub.getSquads(stageId))
  /** the squad whose steps are on the map */
  const [shown, setShown] = useState<number | null>(null)
  const steps = useAnswer<SquadStep[]>(shown === null ? null : `steps ${shown}`, () =>
    window.hub.getSquadSteps(shown ?? 0)
  )
  const top = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    const page = top.current?.closest('main')
    if (page) page.scrollTop = 0
    top.current?.focus({ preventScroll: true })
  }, [])
  if (!stage) return null

  const modes = group.stages.filter((s) => s.code === stage.code && s.mode)
  const codes = group.stages.filter((s) => !s.mode || s.mode === (stage.mode ?? 'Standard'))
  const at = codes.findIndex((s) => s.id === stage.id)
  const [before, after] = [codes[at - 1], at >= 0 ? codes[at + 1] : undefined]
  const detail = level?.data ?? null
  const advice = detail ? stageAdvice(detail, index.enemies) : []
  const facts = [
    ['Recommended level', stage.level],
    ['Sanity', stage.sanity > 0 && stage.sanity],
    ['EXP and LMD', stage.exp > 0 && `${stage.exp} / ${stage.lmd}`],
    ['Operators on the field', detail && detail.limit > 0 && detail.limit],
    ['Life points', detail && detail.life > 0 && detail.life],
    ['Deployment points at the start', detail && detail.dp]
  ].filter(
    (f): f is [string, string | number] => f[1] !== undefined && f[1] !== null && f[1] !== false
  )
  const video = `https://www.youtube.com/results?search_query=${encodeURIComponent(`Arknights ${stage.code} ${stage.name} guide`)}`

  return (
    <article className="stage-page">
      <div className="guide-switch">
        <button type="button" className="shell-button" onClick={onBack}>
          Back
        </button>
        {before && (
          <button type="button" className="shell-button" onClick={() => onOpen(before.id)}>
            Previous: {before.code}
          </button>
        )}
        {after && (
          <button type="button" className="shell-button" onClick={() => onOpen(after.id)}>
            Next: {after.code}
          </button>
        )}
      </div>
      <h2 ref={top} tabIndex={-1}>
        {stage.code} {stage.name}
      </h2>
      <p className="guide-dim">
        {group.name} · {group.label}
      </p>
      {modes.length > 1 && (
        <div className="guide-switch" role="group" aria-label="Mode">
          {modes.map((m) => (
            <button
              key={m.id}
              type="button"
              className="shell-button"
              aria-current={m.id === stage.id ? 'true' : undefined}
              onClick={() => onOpen(m.id)}
            >
              {m.mode}
            </button>
          ))}
        </div>
      )}
      <dl className="stage-facts">
        {facts.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="guide-switch">
        <button
          type="button"
          className="shell-button primary"
          onClick={() => void window.hub.openExternal(video)}
        >
          Find a video guide
        </button>
        <button
          type="button"
          className="shell-button"
          onClick={() =>
            void window.hub.openExternal(
              `https://myrtle.moe/stages/${encodeURIComponent(stage.id)}`
            )
          }
        >
          Enemy paths on myrtle.moe
        </button>
      </div>

      {(stage.description || stage.challenge || stage.extreme) && (
        <section className="guide-card">
          <h3>The stage</h3>
          {stage.description && <p className="stage-text">{stage.description}</p>}
          {stage.challenge && (
            <p className="stage-text">
              <strong>Challenge Mode:</strong> {stage.challenge}
            </p>
          )}
          {stage.extreme && (
            <p className="stage-text">
              <strong>Hardest version:</strong> {stage.extreme}
            </p>
          )}
        </section>
      )}

      {advice.length > 0 && (
        <section className="guide-card">
          <h3>What to bring</h3>
          <ul className="guide-points">
            {advice.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </section>
      )}

      <Squads
        answer={squads}
        index={index}
        characters={characters}
        owned={owned}
        shown={shown}
        steps={steps}
        map={detail?.map ?? []}
        onShow={setShown}
      />

      <section className="guide-card">
        <h3>Map and enemies</h3>
        {!level && <p>Loading…</p>}
        {level && <SourceBadge source={level.state} />}
        {level && !detail && <p>The map of this stage is not available.</p>}
        {detail?.standard && (
          <p className="guide-dim">
            The data of the Story version are not published. These are those of the Standard
            version, whose enemies are stronger.
          </p>
        )}
        {detail && detail.map.length > 0 && <StageMap map={detail.map} />}
        {detail && <Enemies detail={detail} index={index} />}
      </section>

      <Drops stage={stage} index={index} characters={characters} />
    </article>
  )
}

function StageMap({ map, steps = [] }: { map: string[]; steps?: SquadStep[] }): React.JSX.Element {
  const marks = new Map<string, number[]>()
  steps.forEach((s, i) => {
    if (s.do === 'deploy' && s.at)
      marks.set(tileName(s.at), [...(marks.get(tileName(s.at)) ?? []), i + 1])
  })
  const used = LEGEND.filter((t) => map.some((row) => row.includes(t)))
  return (
    <figure className="stage-map">
      <div
        className="stage-tiles"
        role="img"
        aria-label={`Map of ${map[0].length} columns and ${map.length} rows`}
        style={{ gridTemplateColumns: `18px repeat(${map[0].length}, 1fr)` }}
      >
        <span />
        {[...map[0]].map((_, x) => (
          <span key={x} className="tile-label">
            {String.fromCharCode(65 + x)}
          </span>
        ))}
        {map.flatMap((row, y) => [
          <span key={`row ${y}`} className="tile-label">
            {y + 1}
          </span>,
          ...[...row].map((t, x) => {
            const name = tileName([x, y])
            const mark = marks.get(name)
            return (
              <span
                key={name}
                className={`tile tile-${TILES[t]?.look ?? 'closed'}${mark ? ' tile-marked' : ''}`}
                title={`${name}: ${TILES[t]?.name ?? 'Closed'}`}
              >
                {mark?.join(' ')}
              </span>
            )
          })
        ])}
      </div>
      <figcaption>
        {used.map((t) => (
          <span key={t}>
            <i className={`tile tile-${TILES[t].look}`} /> {TILES[t].name}
          </span>
        ))}
      </figcaption>
    </figure>
  )
}

function Enemies({
  detail,
  index
}: {
  detail: StageDetail
  index: StageIndex
}): React.JSX.Element | null {
  const order = { boss: 0, elite: 1, normal: 2 }
  const rows = detail.enemies
    .flatMap((e) => {
      const enemy = index.enemies[e.id]
      const stats = statsOf(enemy, e.level, e.stats)
      return enemy && stats ? [{ ...e, enemy, stats }] : []
    })
    .sort((a, b) => order[a.enemy.kind] - order[b.enemy.kind] || b.count - a.count)
  if (rows.length === 0) return null
  return (
    <div className="guide-table">
      <table className="enemy-table">
        <thead>
          <tr>
            {['Enemy', 'Number', 'HP', 'ATK', 'DEF', 'RES', 'What it does'].map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={`${r.id} ${i}`}>
              <td>
                <strong>{r.enemy.name}</strong>
                <small className="guide-dim">
                  {[
                    r.enemy.kind !== 'normal' && (r.enemy.kind === 'boss' ? 'Boss' : 'Elite'),
                    r.enemy.flying && 'Flying',
                    r.enemy.arts && 'Arts damage'
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </small>
              </td>
              <td>{r.count || 'may appear'}</td>
              <td>{Math.round(r.stats.hp).toLocaleString('en-GB')}</td>
              <td>{Math.round(r.stats.atk).toLocaleString('en-GB')}</td>
              <td>{Math.round(r.stats.def).toLocaleString('en-GB')}</td>
              <td>{Math.round(r.stats.res)}</td>
              <td>
                {r.enemy.notes.map((n) => (
                  <p key={n}>{n}</p>
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Squads({
  answer,
  index,
  characters,
  owned,
  shown,
  steps,
  map,
  onShow
}: {
  answer: Answer<Squad[]> | null
  index: StageIndex
  characters: Character[]
  owned: Set<string>
  shown: number | null
  steps: Answer<SquadStep[]> | null
  map: string[]
  onShow: (id: number | null) => void
}): React.JSX.Element | null {
  if (answer?.state.errorCode === 'disabled') return null
  const byId = new Map(characters.map((c) => [c.id, c]))
  const nameOf = (written: string): string => index.units[written]?.name ?? written
  const list = answer?.data ?? []
  const unit = (u: SquadUnit): React.JSX.Element => {
    const known = index.units[u.name]
    const c = known && byId.get(known.id)
    return (
      <span className="squad-unit">
        {c ? <Picture url={c.icon} shape="face" loading="lazy" /> : <span className="squad-face" />}
        <span>
          <strong>{nameOf(u.name)}</strong>
          <small className="guide-dim">
            {[
              u.skill && `Skill ${u.skill}`,
              u.elite !== undefined && `Elite ${u.elite}`,
              u.level && `level ${u.level}`,
              characters.length > 0 && !c && 'not in the global version'
            ]
              .filter(Boolean)
              .join(' · ')}
          </small>
          {c && owned.has(c.id) && <small className="guide-ok">Owned</small>}
        </span>
      </span>
    )
  }
  return (
    <section className="guide-card">
      <h3>Squads that cleared it</h3>
      {!answer && <p>Loading…</p>}
      {answer && <SourceBadge source={answer.state} />}
      <p className="guide-dim">
        Shared by players of the Chinese server, the most trusted first. Results also depend on
        levels and modules.
      </p>
      {answer?.data && list.length === 0 && (
        <p>No squad has been shared for this stage yet. A video guide may help.</p>
      )}
      <ol className="squad-list">
        {list.map((s) => (
          <li key={s.id}>
            <p className="guide-dim">
              {s.likes.toLocaleString('en-GB')} liked it
              {s.dislikes > 0 && `, ${s.dislikes.toLocaleString('en-GB')} did not`} · by {s.author}
              {s.uploaded && ` · ${new Date(s.uploaded).toLocaleDateString('en-GB')}`}
              {s.challenge !== 'no' &&
                (s.challenge === 'only' ? ' · for Challenge Mode' : ' · also for Challenge Mode')}
            </p>
            <ul className="squad-units">
              {s.operators.map((u, i) => (
                <li key={i}>{unit(u)}</li>
              ))}
            </ul>
            {s.choices.map((c, i) => (
              <details key={i} className="squad-choice">
                <summary>
                  One of {c.length}:{' '}
                  {c
                    .slice(0, 4)
                    .map((u) => nameOf(u.name))
                    .join(', ')}
                  {c.length > 4 && '…'}
                </summary>
                <ul className="squad-units">
                  {c.map((u, k) => (
                    <li key={k}>{unit(u)}</li>
                  ))}
                </ul>
              </details>
            ))}
            <button
              type="button"
              className="shell-button"
              aria-expanded={shown === s.id}
              onClick={() => onShow(shown === s.id ? null : s.id)}
            >
              {shown === s.id ? 'Hide the steps' : 'Show the steps'}
            </button>
            {shown === s.id && <Steps answer={steps} map={map} nameOf={nameOf} />}
          </li>
        ))}
      </ol>
    </section>
  )
}

const VERBS = { deploy: 'Deploy', skill: 'Use the skill of', retreat: 'Retreat' }

function Steps({
  answer,
  map,
  nameOf
}: {
  answer: Answer<SquadStep[]> | null
  map: string[]
  nameOf: (written: string) => string
}): React.JSX.Element {
  if (!answer) return <p>Loading…</p>
  if (!answer.data) return <p>The steps could not be read. Try again shortly.</p>
  if (answer.data.length === 0) return <p>This squad has no written steps.</p>
  return (
    <div className="squad-steps">
      {map.length > 0 && <StageMap map={map} steps={answer.data} />}
      <ol>
        {answer.data.map((s, i) => {
          const conditions = [
            s.kills && `after ${s.kills} ${s.kills === 1 ? 'enemy is' : 'enemies are'} defeated`,
            s.dp && `at ${s.dp} deployment points`
          ].filter(Boolean)
          return (
            <li key={i}>
              {VERBS[s.do]} <strong>{s.name ? nameOf(s.name) : 'the operator'}</strong>
              {s.at && ` ${s.do === 'deploy' ? 'on' : 'from'} ${tileName(s.at)}`}
              {s.facing && `, facing ${s.facing}`}
              {conditions.length > 0 && ` (${conditions.join(', ')})`}
            </li>
          )
        })}
      </ol>
    </div>
  )
}

function Drops({
  stage,
  index,
  characters
}: {
  stage: Stage
  index: StageIndex
  characters: Character[]
}): React.JSX.Element | null {
  const named = stage.drops.flatMap((d) => {
    const item = index.items[d.id]
    const operator = characters.find((c) => c.id === d.id)
    const name = item?.name ?? operator?.name
    return name ? [{ ...d, name, icon: item?.icon ?? operator?.icon }] : []
  })
  if (named.length === 0) return null
  return (
    <section className="guide-card">
      <h3>Drops</h3>
      {DROPS.map(({ kind, label }) => {
        const those = named.filter((d) => d.kind === kind)
        return (
          those.length > 0 && (
            <div key={kind} className="stage-drops">
              <h4>{label}</h4>
              <ul>
                {those.map((d) => (
                  <li key={d.id}>
                    {d.icon && <img src={toImgUrl(d.icon)} alt="" loading="lazy" />}
                    <span>
                      {d.name}
                      {d.rate && <small className="guide-dim">{d.rate}</small>}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )
        )
      })}
    </section>
  )
}
