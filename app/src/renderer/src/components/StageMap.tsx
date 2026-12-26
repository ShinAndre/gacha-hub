import { useEffect, useId, useRef, useState } from 'react'
import {
  readableRoutes,
  type SquadStep,
  type StageDetail,
  type StageIndex,
  type StageRoute
} from '../../../shared/guides'
import type { Character } from '../../../shared/types'
import { toImgUrl } from '../../../shared/imgUrl'
import { EnemyPicture, enemyPictures } from './EnemyPicture'
import { Picture } from './Picture'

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

/** "D5": column and row as written around the map. */
// eslint-disable-next-line react-refresh/only-export-components
export const tileName = ([x, y]: [number, number]): string =>
  `${String.fromCharCode(65 + x)}${y + 1}`

const lessMotion = (): boolean =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

/** `marks`: what stands on a tile, by its name. `children`: drawn over the tiles, one unit for each of them. */
export function Tiles({
  map,
  marks,
  children
}: {
  map: string[]
  marks?: Map<string, React.ReactNode>
  children?: React.ReactNode
}): React.JSX.Element {
  const [columns, rows] = [map[0].length, map.length]
  const used = LEGEND.filter((t) => map.some((row) => row.includes(t)))
  return (
    <>
      <div
        className="stage-tiles"
        role="img"
        aria-label={`Map of ${columns} columns and ${rows} rows`}
        style={{ gridTemplateColumns: `18px repeat(${columns}, 1fr)` }}
      >
        <span />
        {[...map[0]].map((_, x) => (
          <span key={x} className="tile-label">
            {String.fromCharCode(65 + x)}
          </span>
        ))}
        {map.flatMap((row, y) => [
          <span key={`row ${y}`} className="tile-label" style={{ gridColumn: 1, gridRow: y + 2 }}>
            {y + 1}
          </span>,
          ...[...row].map((t, x) => {
            const name = tileName([x, y])
            const mark = marks?.get(name)
            return (
              <span
                key={name}
                className={`tile tile-${TILES[t]?.look ?? 'closed'}${mark ? ' tile-marked' : ''}`}
                style={{ gridColumn: x + 2, gridRow: y + 2 }}
                title={`${name}: ${TILES[t]?.name ?? 'Closed'}`}
              >
                {mark}
              </span>
            )
          })
        ])}
        {children && (
          <svg
            className="stage-paths"
            viewBox={`0 0 ${columns} ${rows}`}
            preserveAspectRatio="none"
            style={{ gridArea: `2 / 2 / span ${rows} / span ${columns}` }}
          >
            {children}
          </svg>
        )}
      </div>
      <figcaption>
        {used.map((t) => (
          <span key={t}>
            <i className={`tile tile-${TILES[t].look}`} /> {TILES[t].name}
          </span>
        ))}
      </figcaption>
    </>
  )
}

const drawn = (r: StageRoute): string =>
  r.parts.map((p) => `M${p.map(([x, y]) => `${x + 0.5} ${y + 0.5}`).join('L')}`).join('')
const length = (r: StageRoute): number =>
  r.parts.reduce(
    (n, p) => n + p.slice(1).reduce((m, [x, y], i) => m + Math.hypot(x - p[i][0], y - p[i][1]), 0),
    0
  )

/** The map with the enemies that walk over it. */
export function EnemyMap({
  detail,
  index
}: {
  detail: StageDetail
  index: StageIndex
}): React.JSX.Element {
  const [only, setOnly] = useState<string | null>(null)
  const [playing, setPlaying] = useState(() => !lessMotion())
  const svg = useRef<SVGGElement>(null)
  const id = useId()
  const named = [...new Set(detail.routes.flatMap((r) => r.enemies))].filter(
    (e) => index.enemies[e]
  )
  const all = detail.routes.filter((r) => only === null || r.enemies.includes(only))
  const routes = readableRoutes(all)
  useEffect(() => {
    const drawing = svg.current?.ownerSVGElement
    if (playing) drawing?.unpauseAnimations?.()
    else drawing?.pauseAnimations?.()
  }, [playing])
  return (
    <figure className="stage-map">
      <Tiles map={detail.map}>
        <g ref={svg}>
          {routes.map((r, i) => {
            const enemy = only ?? r.enemies.find((e) => index.enemies[e])
            const seconds = Math.max(2, length(r) * 0.55)
            return (
              // starts again when the choice changes, so that the enemies leave together
              <g key={`${only} ${i}`}>
                <path
                  id={`${id}${i}`}
                  className={`stage-path${r.flying ? ' stage-path-flying' : ''}`}
                  d={drawn(r)}
                />
                <g>
                  <circle className="stage-walker" r="0.36" />
                  {enemy && (
                    <image
                      href={toImgUrl(enemyPictures(enemy)[0])}
                      x="-0.33"
                      y="-0.33"
                      width="0.66"
                      height="0.66"
                      // the SVG element has this event too
                      // eslint-disable-next-line react/no-unknown-property
                      onError={(e) => {
                        const other = enemyPictures(enemy)[1]
                        const address = other && toImgUrl(other)
                        const image = e.currentTarget
                        if (address && image.getAttribute('href') !== address)
                          image.setAttribute('href', address)
                      }}
                    />
                  )}
                  <animateMotion dur={`${seconds}s`} repeatCount="indefinite" path={drawn(r)} />
                </g>
              </g>
            )
          })}
        </g>
      </Tiles>
      {routes.length < all.length && (
        <p className="guide-dim">
          {routes.length} of {all.length} paths shown, from every entrance first.
          {only === null && ' Pick an enemy to see its own.'}
        </p>
      )}
      {routes.length > 0 && (
        <div className="map-tools">
          <button type="button" className="shell-button" onClick={() => setPlaying(!playing)}>
            {playing ? 'Stop the enemies' : 'Move the enemies'}
          </button>
          <div className="map-enemies" role="group" aria-label="Paths shown">
            <button
              type="button"
              aria-pressed={only === null}
              className="shell-button"
              onClick={() => setOnly(null)}
            >
              All paths
            </button>
            {named.map((e) => (
              <button
                key={e}
                type="button"
                aria-pressed={only === e}
                className="map-enemy"
                title={index.enemies[e].name}
                aria-label={index.enemies[e].name}
                onClick={() => setOnly(only === e ? null : e)}
              >
                <EnemyPicture id={e} />
              </button>
            ))}
          </div>
        </div>
      )}
    </figure>
  )
}

/** Who stands where once the first `count` steps are done, by the name of the tile. */
// eslint-disable-next-line react-refresh/only-export-components
export function standingAfter(
  steps: SquadStep[],
  count: number
): Map<string, { step: SquadStep; number: number }> {
  const standing = new Map<string, { step: SquadStep; number: number }>()
  steps.slice(0, count).forEach((step, i) => {
    if (step.do === 'deploy' && step.at) standing.set(tileName(step.at), { step, number: i + 1 })
    if (step.do !== 'retreat') return
    for (const [tile, s] of standing)
      if ((step.at && tile === tileName(step.at)) || (step.name && s.step.name === step.name))
        standing.delete(tile)
  })
  return standing
}

// eslint-disable-next-line react-refresh/only-export-components
export const VERBS = { deploy: 'Deploy', skill: 'Use the skill of', retreat: 'Retreat' }
// eslint-disable-next-line react-refresh/only-export-components
export const TURN: Record<string, number> = { up: 0, right: 90, down: 180, left: 270 }
const STEP_TIME = 1400

/** The steps of a squad, one after the other on the map. */
export function StepsMap({
  map,
  steps,
  nameOf,
  characterOf
}: {
  map: string[]
  steps: SquadStep[]
  nameOf: (written: string) => string
  characterOf: (written: string) => Character | undefined
}): React.JSX.Element {
  /** the step shown last: all of them until it is played */
  const [at, setAt] = useState(steps.length - 1)
  const [playing, setPlaying] = useState(false)
  const last = steps.length - 1
  useEffect(() => {
    if (!playing) return
    const timer = setTimeout(() => {
      if (at >= last) setPlaying(false)
      else setAt(at + 1)
    }, STEP_TIME)
    return () => clearTimeout(timer)
  }, [playing, at, last])
  const go = (to: number): void => {
    setPlaying(false)
    setAt(to)
  }

  const standing = standingAfter(steps, at + 1)
  const now = steps[at]
  /** the skill is used where its operator stands */
  const acting = (tile: string, name: string): boolean =>
    now?.do !== 'retreat' &&
    (now?.at ? tileName(now.at) === tile : Boolean(now?.name) && now?.name === name)
  const marks = new Map(
    [...standing].map(([tile, { step, number }]) => {
      const c = characterOf(step.name)
      return [
        tile,
        <span
          key={`${tile} ${number}`}
          className={`map-unit${acting(tile, step.name) ? ` map-unit-${now.do}` : ''}`}
          title={nameOf(step.name)}
        >
          {c && <Picture url={c.icon} shape="face" />}
          {step.facing && (
            <i className="map-facing" style={{ rotate: `${TURN[step.facing] ?? 0}deg` }} />
          )}
          <b>{number}</b>
        </span>
      ]
    })
  )
  return (
    <div className="squad-steps">
      {map.length > 0 && (
        <figure className="stage-map">
          <Tiles map={map} marks={marks} />
          <div className="map-tools">
            <button
              type="button"
              className="shell-button primary"
              onClick={() => {
                if (!playing && at >= last) setAt(0)
                setPlaying(!playing)
              }}
            >
              {playing ? 'Pause' : 'Play the steps'}
            </button>
            <button
              type="button"
              className="shell-button"
              disabled={at <= 0}
              onClick={() => go(at - 1)}
            >
              Previous step
            </button>
            <button
              type="button"
              className="shell-button"
              disabled={at >= last}
              onClick={() => go(at + 1)}
            >
              Next step
            </button>
          </div>
        </figure>
      )}
      <ol>
        {steps.map((s, i) => {
          const conditions = [
            s.kills && `after ${s.kills} ${s.kills === 1 ? 'enemy is' : 'enemies are'} defeated`,
            s.dp && `at ${s.dp} deployment points`
          ].filter(Boolean)
          return (
            <li
              key={i}
              aria-current={i === at ? 'step' : undefined}
              data-later={i > at || undefined}
            >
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
