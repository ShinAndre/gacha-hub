import { useEffect, useMemo, useRef, useState } from 'react'
import { findStages } from '../../../shared/find-stage'
import {
  stageAdvice,
  type Squad,
  type Stage,
  type StageDetail,
  type StageIndex
} from '../../../shared/guides'
import { isForEverybody, rankSquads, type FittedSquad } from '../../../shared/live-help'
import {
  beginAgain,
  follow,
  isOver,
  lookAt,
  NEW_MATCH,
  type Match
} from '../../../shared/live-match'
import { isFollowed, moveBy, nextStep, waitsFor } from '../../../shared/live-plan'
import { suggest, type Suggestion } from '../../../shared/suggest'
import type { Character } from '../../../shared/types'
import { readGame } from '../read-game'
import { Picture } from './Picture'
import { tileName, Tiles, TURN, VERBS } from './StageMap'
import './guides.css'
import './overlay.css'

interface Base {
  index: StageIndex
  characters: Map<string, Character>
  /** ids of the operators used last */
  team: string[]
}

async function loadBase(): Promise<Base> {
  const { hub } = window
  const [sources, settings] = await Promise.all([hub.getSources(), hub.getSettings()])
  const of = (id: string): unknown => sources.find((s) => s.state.providerId === id)?.data
  const index = of('ak.stages') as StageIndex | undefined
  if (!index) throw new Error('the stages are not there')
  const characters = (of('ak.characters') as Character[] | undefined) ?? []
  return {
    index,
    characters: new Map(characters.map((c) => [c.id, c])),
    team: settings.akTeam ?? []
  }
}

/** Enemies that change what to do, the next ones to come. */
function coming(
  detail: StageDetail | null,
  index: StageIndex,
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

/** How long it stays after the last sight of a match, or of the title of a stage: the squad is chosen after that. */
const STAYS = { match: 6000, title: 30_000 }
/** Stages of the same name whose enemies are counted to tell them apart. */
const MOST_ALIKE = 6

const enemiesOf = (d: StageDetail): number => d.enemies.reduce((n, e) => n + e.count, 0)

/** What is drawn over the game. Nothing in it can be clicked. */
export function Overlay({
  stageId,
  squadId
}: {
  /** null: recognised on the screen */
  stageId: string | null
  /** null: the one that suits the operators best */
  squadId: number | null
}): React.JSX.Element | null {
  const [base, setBase] = useState<Base | null>(null)
  useEffect(() => {
    document.documentElement.dataset.overlay = ''
    let timer: ReturnType<typeof setTimeout>
    // it may open with the app, before the stages have been downloaded
    const load = (): void =>
      void loadBase().then(setBase, (e) => {
        console.error('overlay not loaded', e)
        timer = setTimeout(load, 5000)
      })
    load()
    return () => clearTimeout(timer)
  }, [])
  return base && <Help base={base} stageId={stageId} squadId={squadId} />
}

function Help({
  base,
  stageId,
  squadId
}: {
  base: Base
  stageId: string | null
  squadId: number | null
}): React.JSX.Element | null {
  const { index, characters } = base
  const [stages, setStages] = useState<Stage[]>(() =>
    index.groups.flatMap((g) => g.stages).filter((s) => s.id === stageId)
  )
  const [match, setMatch] = useState<Match>(NEW_MATCH)
  // opened by hand it is there at once, also before the game
  const [sight, setSight] = useState<'match' | 'title' | null>(stageId ? 'title' : null)
  const [game, setGame] = useState<boolean | null>(null)
  const [taken, setTaken] = useState('')
  const advised = useRef<Suggestion | null>(null)
  /** the stage whose video guides F10 opens */
  const guided = useRef<string | null>(null)
  const api = window.overlay

  useEffect(() => {
    if (!api) return
    let timer: ReturnType<typeof setTimeout>
    const see = (what: 'match' | 'title'): void => {
      clearTimeout(timer)
      setSight(what)
      timer = setTimeout(() => setSight(null), STAYS[what])
    }
    const end = readGame(
      api,
      (seen) => {
        if (seen.what === 'match') {
          see('match')
          setMatch((m) => {
            const a = advised.current
            return lookAt(m, seen.reading, seen.row, a && { id: a.character.id, at: a.at })
          })
        } else if (seen.what === 'title') {
          const found = findStages(seen.text, index)
          if (found.length === 0) return false
          see('title')
          setStages((old) =>
            old.map((s) => s.id).join() === found.map((s) => s.id).join() ? old : found
          )
          setMatch((m) => (m.total === null ? m : beginAgain(m)))
          return true
        }
        return false
      },
      setGame
    )
    const offKey = api.onKey((key) => {
      if (key !== 'guide')
        return setMatch((m) =>
          m.plan ? { ...m, progress: moveBy(m.plan, m.progress, key === 'back' ? -1 : 1) } : m
        )
      if (guided.current)
        api.guide(guided.current).catch((e) => console.error('video guide not opened', e))
    })
    const offTaken = api.onTaken(setTaken)
    return () => {
      clearTimeout(timer)
      end()
      offKey()
      offTaken()
    }
  }, [api, index])
  useEffect(() => void api?.show(sight !== null), [api, sight])

  // the levels of the stages it can be
  const [details, setDetails] = useState<Record<string, StageDetail>>({})
  useEffect(() => {
    let alive = true
    for (const s of stages.slice(0, MOST_ALIKE))
      window.hub.getStage(s.id).then(
        ({ data }) => alive && data && setDetails((d) => ({ ...d, [s.id]: data })),
        (e) => console.error('stage not read', e)
      )
    return () => {
      alive = false
    }
  }, [stages])
  const stage =
    (stages.length > 1 &&
      match.total !== null &&
      stages.find((s) => details[s.id] && enemiesOf(details[s.id]) === match.total)) ||
    stages[0]
  const id = stage?.id
  const detail = (id && details[id]) || null

  const [squads, setSquads] = useState<{ of: string; list: Squad[] } | null>(null)
  useEffect(() => {
    if (!id) return
    let alive = true
    window.hub.getSquads(id).then(
      ({ data }) => alive && setSquads({ of: id, list: data ?? [] }),
      (e) => {
        console.error('squads not read', e)
        if (alive) setSquads({ of: id, list: [] })
      }
    )
    return () => {
      alive = false
    }
  }, [id])

  const [videos, setVideos] = useState<{ of: string; by: string } | null>(null)
  useEffect(() => {
    guided.current = null
    if (!id) return
    let alive = true
    window.hub.getStageVideos(id).then(
      ({ data }) => {
        if (!alive || !data?.length) return
        guided.current = id
        setVideos({ of: id, by: data[0].by })
      },
      (e) => console.error('videos not read', e)
    )
    return () => {
      alive = false
    }
  }, [id])

  // the operators seen in this match; before it, those of the last one
  const seen = match.field.team
  const teamKey = (seen.length > 0 ? seen : base.team).join()
  const characterOf = useMemo(
    () =>
      (w: string): Character | undefined =>
        characters.get(index.units[w]?.id ?? ''),
    [characters, index]
  )
  const fitted = useMemo<FittedSquad | null>(() => {
    if (!squads || squads.of !== id || !teamKey) return null
    const team = teamKey.split(',').flatMap((c) => characters.get(c) ?? [])
    const ranked = rankSquads(squads.list, team, characterOf)
    return ranked.find((f) => f.squad.id === squadId) ?? ranked.find(isForEverybody) ?? null
  }, [squads, id, teamKey, characters, characterOf, squadId])

  const { round } = match
  const started = seen.length > 0
  const busy = match.field.out.size > 0
  const planned = match.plan !== null
  useEffect(() => {
    // once somebody is on the field the squad stays the same
    if (!fitted || !started || (busy && planned)) return
    let alive = true
    window.hub.getSquadSteps(fitted.squad.id).then(
      ({ data }) => {
        if (!alive || !data?.length) return
        const who = data.map((s) => fitted.cast.get(s.name)?.character?.id)
        setMatch((m) => (m.round === round ? follow(m, { steps: data, who }) : m))
      },
      (e) => console.error('steps not read', e)
    )
    return () => {
      alive = false
    }
    // `planned` and `busy` only hold it back: they do not ask for the steps again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitted, round, started])

  // the team is remembered: the next time it is known before the match
  const saved = useRef(base.team.join())
  useEffect(() => {
    if (!busy || seen.length > 13 || seen.join() === saved.current) return
    saved.current = seen.join()
    window.hub
      .setSettings({ akTeam: [...seen] })
      .catch((e) => console.error('operators not saved', e))
  }, [busy, seen])

  const plan = match.plan && isFollowed(match.plan, match.field.out) ? match.plan : null
  const over = plan !== null && isOver(match)
  const ended = match.total !== null && match.kills >= match.total
  const advice = useMemo<Suggestion | null>(() => {
    if (!started || (plan && !over) || ended) return null
    const cards = [...match.field.hand.values()].sort((a, b) => b.place - a.place)
    return suggest({
      detail,
      index,
      kills: match.kills,
      hand: cards.flatMap((h) => {
        const character = characters.get(h.id)
        return character ? [{ character, state: h.state }] : []
      }),
      out: [...match.field.out].flatMap((c) => characters.get(c) ?? []),
      taken: [...match.placed.values()]
    })
  }, [started, plan, over, ended, match, detail, index, characters])
  useEffect(() => {
    advised.current = advice
  }, [advice])

  if (sight === null && stageId === null) return null

  const nameOf = (w: string): string => {
    const part = fitted?.cast.get(w)
    const name = part?.character?.name ?? index.units[w]?.name ?? w
    if (!w) return 'the operator'
    return part?.swap ? `${name} (instead of ${index.units[w]?.name ?? 'another one'})` : name
  }
  const at = plan ? nextStep(plan, match.progress) : 0
  const now = ended ? undefined : plan?.steps[at]
  const waits = plan
    ? waitsFor(plan, at, {
        kills: match.kills,
        dp: match.dp,
        hand: match.field.hand,
        out: match.field.out
      })
    : {}
  const moments = [
    waits.kills !== undefined && `${waits.kills} defeated`,
    waits.dp !== undefined && `${waits.dp} points`,
    waits.card === 'dear' && waits.dp === undefined && 'enough points',
    waits.card === 'cooling' && 'it to be ready again'
  ].filter(Boolean)
  const target = now?.at ?? advice?.at
  const facing = now ? now.do === 'deploy' && now.facing : advice?.facing
  const face = now
    ? (characters.get(plan?.who[at] ?? '') ?? characterOf(now.name))
    : advice?.character

  const marks = new Map(
    [...match.placed].map(([who, tile]) => {
      const name = tileName(tile)
      const c = characters.get(who)
      return [
        name,
        <span key={name} className="map-unit">
          {c && <Picture url={c.icon} shape="face" />}
        </span>
      ]
    })
  )
  if (target)
    marks.set(
      tileName(target),
      <span key="now" className="map-unit overlay-target">
        {face && <Picture url={face.icon} shape="face" />}
        {facing && <i className="map-facing" style={{ rotate: `${TURN[facing] ?? 0}deg` }} />}
      </span>
    )
  const later = (now && plan ? plan.steps : [])
    .flatMap((s, i) => (i > at && !match.progress.done.has(i) ? [s] : []))
    .slice(0, 2)
  const tips = detail ? stageAdvice(detail, index.enemies) : []
  // where they went is only known for those who followed the advice
  const unplaced = [...match.field.out].some((c) => !match.placed.has(c))
  const full = detail !== null && detail.limit > 0 && match.field.out.size >= detail.limit

  return (
    <main className="overlay">
      <header>
        <strong>{stage ? `${stage.code} ${stage.name}` : 'Stage not recognised'}</strong>
        <span>
          {game === false
            ? 'Arknights is not open'
            : match.total === null
              ? 'Waiting for the stage to start'
              : `${match.kills}/${match.total} defeated${match.dp === null ? '' : `, ${match.dp} points`}`}
        </span>
      </header>
      {now && (
        <section className="overlay-now" data-ready={moments.length === 0 || undefined}>
          {face && <Picture url={face.icon} shape="face" />}
          <div>
            <b>{moments.length === 0 ? 'Now' : `Wait for ${moments.join(' and ')}`}</b>
            <p>
              {VERBS[now.do]} <strong>{nameOf(now.name)}</strong>
              {now.at && ` ${now.do === 'deploy' ? 'on' : 'from'} ${tileName(now.at)}`}
              {now.facing && `, facing ${now.facing}`}
            </p>
          </div>
        </section>
      )}
      {advice && (
        <section className="overlay-now" data-ready={advice.state === 'ready' || undefined}>
          <Picture url={advice.character.icon} shape="face" />
          <div>
            <b>{advice.state === 'ready' ? 'Now' : 'Wait for enough points'}</b>
            <p>
              Deploy <strong>{advice.character.name}</strong>
              {advice.at && ` on ${tileName(advice.at)}`}
              {advice.at && unplaced && ' or the nearest free tile'}
              {advice.facing && `, facing ${advice.facing}`}
            </p>
            <p>{advice.why}</p>
          </div>
        </section>
      )}
      {started && !now && !advice && (
        <p className="overlay-line">
          {ended
            ? 'All the enemies are defeated.'
            : full
              ? 'The field is full: use the skills, or retreat a Vanguard to make room.'
              : 'Nobody can be deployed now: use the skills when they are ready.'}
        </p>
      )}
      {target && detail && detail.map.length > 0 && (
        <figure className="stage-map">
          <Tiles map={detail.map} marks={marks} />
        </figure>
      )}
      {later.length > 0 && (
        <ol className="overlay-next">
          {later.map((s, i) => (
            <li key={i}>
              {VERBS[s.do]} {nameOf(s.name)}
              {s.at && ` ${s.do === 'deploy' ? 'on' : 'from'} ${tileName(s.at)}`}
              {s.kills !== undefined && `, after ${s.kills} defeated`}
            </li>
          ))}
        </ol>
      )}
      {coming(detail, index, match.kills).map((e) => (
        <p
          key={e.id}
          className="overlay-line"
          data-soon={(match.total !== null && e.after - match.kills <= SOON) || undefined}
        >
          <b>{e.what}:</b> {e.name}, after {e.after} others
        </p>
      ))}
      {!started && stage && (
        <>
          {fitted && (
            <p className="overlay-line">
              Your last team can follow a shared squad:{' '}
              {[...new Set([...fitted.cast.values()].flatMap((p) => p.character?.name ?? []))].join(
                ', '
              )}
              .
            </p>
          )}
          {tips.slice(0, 4).map((a) => (
            <p key={a} className="overlay-line">
              {a}
            </p>
          ))}
        </>
      )}
      {started && !plan && !ended && (
        <p className="overlay-line">
          {match.plan
            ? 'You are playing it your own way: advice from the map and your operators.'
            : 'No full shared squad suits your operators: advice from the map and your operators.'}
        </p>
      )}
      {videos && videos.of === id && (
        <p className="overlay-line">
          <b>F10:</b> video guide by {videos.by}
        </p>
      )}
      <footer>
        {plan && 'F6 back, F7 next, '}F8 hide, F9 move
        {taken && `. Used by another program: ${taken}`}
      </footer>
    </main>
  )
}
