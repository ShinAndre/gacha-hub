import { useMemo, useState } from 'react'
import {
  calculate,
  isFgoBench,
  type Bench,
  type BenchBuild,
  type BenchPair
} from '../../../shared/bench'
import { accountBuild, startBuild } from '../../../shared/bench-start'
import type { Build, Character, GameId, ShowcaseCharacter } from '../../../shared/types'
import { useBench } from '../hooks'
import { useStore } from '../store'
import { BenchEditor } from './BenchEditor'
import { BenchResultCard } from './BenchResult'
import { whole } from './benchNames'
import { FgoBenchOpen } from './FgoBench'
import { SourceBadge } from './SourceBadge'
import { usePair } from './usePair'
import './bench.css'

interface Of {
  game: GameId
  character: Character
  build: Build | null
  mine?: ShowcaseCharacter
}

/** A build of the open character to try, under its page in every theme. Remount (key) per character. */
export function BenchView(props: Of): React.JSX.Element {
  const [open, setOpen] = useState(false)
  return (
    <section className="bench" aria-labelledby="bench-heading">
      <div className="bench-intro">
        <h3 id="bench-heading">Build test</h3>
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? 'Close the build test' : 'Test a build'}
        </button>
      </div>
      {open ? (
        <BenchRead {...props} />
      ) : (
        <p className="bench-dim">
          {props.game === 'fgo'
            ? 'Change Craft Essence, skills and cards of the turn, and see what becomes of damage and NP.'
            : 'Change Light Cone, relics and substats, and see what becomes of stats and damage.'}
        </p>
      )}
    </section>
  )
}

function BenchRead(props: Of): React.JSX.Element {
  const { bench, state } = useBench(props.game, props.character.id)
  if (!bench)
    return (
      <p role="status">
        {!state
          ? props.game === 'fgo'
            ? 'Reading skills, Noble Phantasms and Craft Essences…'
            : 'Reading moves, Light Cones and relics…'
          : state.errorCode === 'disabled'
            ? 'The source of the build test is off in the settings.'
            : 'The data of the build test could not be read. They are asked for again at the next refresh.'}
      </p>
    )
  return (
    <>
      {isFgoBench(bench) ? (
        <FgoBenchOpen character={props.character} bench={bench} />
      ) : (
        <BenchOpen {...props} bench={bench} />
      )}
      <div className="bench-sources">
        {state && <SourceBadge source={state} />}
        {bench.sources.map((s) => (
          <button key={s.url} type="button" onClick={() => void window.hub.openExternal(s.url)}>
            Open on {s.label}
          </button>
        ))}
      </div>
    </>
  )
}

function BenchOpen({
  game,
  character,
  build,
  mine,
  bench
}: Of & { bench: Bench }): React.JSX.Element {
  const recommended = useMemo(() => startBuild(bench, build), [bench, build])
  const account = useMemo(() => mine && accountBuild(bench, mine), [bench, mine])
  const id = `${game}:${character.id}`
  const saved = useStore().settings?.bench?.[id]
  const [pair, change] = usePair<BenchPair>(
    saved,
    { a: account ?? recommended, b: account ?? recommended },
    (now) => ({ bench: { [id]: now } })
  )
  const [side, setSide] = useState<'a' | 'b'>('a')
  const other = side === 'a' ? 'b' : 'a'
  const b = pair[side]
  const edit = (part: Partial<BenchBuild>): void =>
    change((p) => ({ ...p, [side]: { ...p[side], ...part } }))
  const now = useMemo(() => calculate(bench, b), [bench, b])
  const than = useMemo(() => calculate(bench, pair[other]), [bench, pair, other])
  /** The gear of another build in the same fight. */
  const take = (from: BenchBuild): void =>
    edit({
      ...from,
      turns: b.turns,
      enemies: b.enemies,
      enemyLevel: b.enemyLevel,
      weak: b.weak,
      broken: b.broken,
      toughness: b.toughness,
      punchline: b.punchline,
      banger: b.banger,
      team: b.team
    })
  return (
    <>
      <div className="bench-in">
        <div className="bench-edit">
          <div className="bench-starts">
            {account && (
              <button type="button" onClick={() => take(account)}>
                As in the game now
              </button>
            )}
            <button type="button" onClick={() => take(recommended)}>
              {build ? 'Recommended build' : 'An average build'}
            </button>
            <button
              type="button"
              onClick={() =>
                edit({
                  level: 80,
                  ascension: undefined,
                  coneLevel: 80,
                  coneAscension: undefined,
                  levels: recommended.levels,
                  locked: [],
                  mainValues: {}
                })
              }
            >
              All levels at maximum
            </button>
          </div>
          <BenchEditor bench={bench} b={b} result={now} edit={edit} />
        </div>
        <BenchResultCard
          bench={bench}
          b={b}
          now={now}
          than={than}
          side={side}
          onSide={setSide}
          onCopy={() => change((p) => ({ ...p, [other]: p[side] }))}
        />
      </div>
      <div className="bench-dock" aria-hidden>
        <span>Damage in one cycle</span>
        <b>{whole(now.perCycle)}</b>
      </div>
    </>
  )
}
