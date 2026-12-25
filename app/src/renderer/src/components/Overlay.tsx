import { useEffect, useMemo, useState } from 'react'
import {
  stageAdvice,
  type Squad,
  type SquadStep,
  type StageDetail,
  type StageIndex
} from '../../../shared/guides'
import { fitSquad, follow, moveBy, START, type Progress } from '../../../shared/live-help'
import type { Character } from '../../../shared/types'
import { readGame } from '../read-game'
import { Picture } from './Picture'
import { standingAfter, tileName, Tiles, TURN, VERBS } from './StageMap'
import './guides.css'
import './overlay.css'

interface Loaded {
  index: StageIndex
  characters: Character[]
  team: string[]
  detail: StageDetail | null
  squad: Squad | null
  steps: SquadStep[]
}

async function load(stageId: string, squadId: number | null): Promise<Loaded> {
  const { hub } = window
  const [sources, settings, stage, squads, steps] = await Promise.all([
    hub.getSources(),
    hub.getSettings(),
    hub.getStage(stageId),
    squadId === null ? null : hub.getSquads(stageId),
    squadId === null ? null : hub.getSquadSteps(squadId)
  ])
  const of = (id: string): unknown => sources.find((s) => s.state.providerId === id)?.data
  const index = of('ak.stages') as StageIndex | undefined
  if (!index) throw new Error('the stages are not there')
  return {
    index,
    characters: (of('ak.characters') as Character[] | undefined) ?? [],
    team: settings.akTeam ?? [],
    detail: stage.data,
    squad: squads?.data?.find((s) => s.id === squadId) ?? null,
    steps: steps?.data ?? []
  }
}

/** Enemies that change what to do, the next ones to come. */
function coming(
  { detail, index }: Loaded,
  kills: number
): { id: string; name: string; what: string; after: number }[] {
  return (detail?.arrivals ?? [])
    .flatMap(({ id, after }) => {
      const enemy = index.enemies[id]
      if (!enemy || after < kills) return []
      const what = enemy.kind === 'boss' ? 'Boss' : enemy.flying ? 'Flying' : null
      return what ? [{ id, name: enemy.name, what, after }] : []
    })
    .sort((a, b) => a.after - b.after)
    .slice(0, 2)
}
const SOON = 5

/** What is drawn over the game. Nothing in it can be clicked. */
export function Overlay({
  stageId,
  squadId
}: {
  stageId: string
  squadId: number | null
}): React.JSX.Element {
  const [data, setData] = useState<Loaded | 'failed' | null>(null)
  useEffect(() => {
    document.documentElement.dataset.overlay = ''
    load(stageId, squadId).then(setData, (e) => {
      console.error('overlay not loaded', e)
      setData('failed')
    })
  }, [stageId, squadId])
  if (data === 'failed')
    return <main className="overlay">The stage could not be read. Open it again from the app.</main>
  return data ? <Help data={data} stageId={stageId} /> : <main className="overlay">Loading…</main>
}

function Help({ data, stageId }: { data: Loaded; stageId: string }): React.JSX.Element {
  const { index, characters, steps, detail, squad } = data
  const [progress, setProgress] = useState<Progress>(START)
  const [total, setTotal] = useState<number | null>(null)
  const [game, setGame] = useState<boolean | null>(null)
  const api = window.overlay
  useEffect(() => {
    if (!api) return
    const end = readGame(
      api.findGame,
      (r) => {
        if (r.total !== null) setTotal(r.total)
        setProgress((p) => follow(steps, p, r))
      },
      setGame
    )
    const off = api.onKey((key) => setProgress((p) => moveBy(steps, p, key === 'back' ? -1 : 1)))
    return () => {
      end()
      off()
    }
  }, [api, steps])

  const { nameOf, faceOf } = useMemo(() => {
    const byId = new Map(characters.map((c) => [c.id, c]))
    const characterOf = (w: string): Character | undefined => byId.get(index.units[w]?.id ?? '')
    const team = data.team.flatMap((id) => byId.get(id) ?? [])
    const cast = squad ? fitSquad(squad, team, characterOf).cast : null
    const playing = (w: string): Character | undefined => cast?.get(w)?.character ?? characterOf(w)
    return {
      faceOf: playing,
      nameOf: (w: string) => {
        const part = cast?.get(w)
        const name = playing(w)?.name ?? index.units[w]?.name ?? w
        if (!w) return 'the operator'
        if (part?.swap) return `${name} (instead of ${index.units[w]?.name ?? 'another one'})`
        return part && !part.character ? `${name} (missing)` : name
      }
    }
  }, [characters, index, data.team, squad])

  const stage = index.groups.flatMap((g) => g.stages).find((s) => s.id === stageId)
  const now = steps[progress.at]
  const waits = [
    now?.kills !== undefined && now.kills > progress.kills && `${now.kills} defeated`,
    now?.dp !== undefined && progress.dp !== null && now.dp > progress.dp && `${now.dp} points`
  ].filter(Boolean)
  const free = now?.do === 'deploy' && now.dp === undefined
  const taken = new URLSearchParams(window.location.search).get('taken')
  const special = coming(data, progress.kills)
  const advice = detail ? stageAdvice(detail, index.enemies) : []

  const marks = new Map(
    [...standingAfter(steps, progress.at)].map(([tile, { step }]) => {
      const c = faceOf(step.name)
      return [
        tile,
        <span key={tile} className="map-unit">
          {c && <Picture url={c.icon} shape="face" />}
        </span>
      ]
    })
  )
  if (now?.at)
    marks.set(
      tileName(now.at),
      <span key="now" className="map-unit overlay-target">
        {now.do === 'deploy' && now.facing && (
          <i className="map-facing" style={{ rotate: `${TURN[now.facing] ?? 0}deg` }} />
        )}
      </span>
    )

  return (
    <main className="overlay">
      <header>
        <strong>
          {stage?.code} {stage?.name}
        </strong>
        <span>
          {game === false
            ? 'Arknights is not open'
            : total === null
              ? 'Waiting for the stage to start'
              : `${progress.kills}/${total} defeated${progress.dp === null ? '' : `, ${progress.dp} points`}`}
        </span>
      </header>
      {now && (
        <section className="overlay-now" data-ready={progress.ready || undefined}>
          {faceOf(now.name) && <Picture url={faceOf(now.name)?.icon ?? ''} shape="face" />}
          <div>
            <b>
              {progress.ready
                ? free
                  ? 'As soon as you have the points'
                  : 'Now'
                : `Wait for ${waits.join(' and ') || 'the moment'}`}
            </b>
            <p>
              {VERBS[now.do]} <strong>{nameOf(now.name)}</strong>
              {now.at && ` ${now.do === 'deploy' ? 'on' : 'from'} ${tileName(now.at)}`}
              {now.facing && `, facing ${now.facing}`}
            </p>
          </div>
        </section>
      )}
      {steps.length > 0 && !now && <p className="overlay-line">All the steps are done.</p>}
      {now && detail && detail.map.length > 0 && (
        <figure className="stage-map">
          <Tiles map={detail.map} marks={marks} />
        </figure>
      )}
      {steps.length > progress.at + 1 && (
        <ol className="overlay-next">
          {steps.slice(progress.at + 1, progress.at + 3).map((s, i) => (
            <li key={i}>
              {VERBS[s.do]} {nameOf(s.name)}
              {s.at && ` ${s.do === 'deploy' ? 'on' : 'from'} ${tileName(s.at)}`}
              {s.kills !== undefined && `, after ${s.kills} defeated`}
            </li>
          ))}
        </ol>
      )}
      {special.map((e) => (
        <p
          key={e.id}
          className="overlay-line"
          data-soon={(total !== null && e.after - progress.kills <= SOON) || undefined}
        >
          <b>{e.what}:</b> {e.name}, after {e.after} others
        </p>
      ))}
      {steps.length === 0 && (
        <>
          <p className="overlay-line">
            {squad ? 'This squad has no written steps.' : 'No shared squad suits your operators.'}{' '}
            General advice:
          </p>
          {advice.slice(0, 4).map((a) => (
            <p key={a} className="overlay-line">
              {a}
            </p>
          ))}
        </>
      )}
      <footer>
        F6 back, F7 next, F8 hide, F9 move
        {taken && `. Used by another program: ${taken}`}
      </footer>
    </main>
  )
}
