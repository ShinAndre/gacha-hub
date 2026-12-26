import { useMemo, useState } from 'react'
import {
  calculateFgo,
  startFgo,
  type FgoBench,
  type FgoBuild,
  type FgoPair
} from '../../../shared/fgo-bench'
import type { Character } from '../../../shared/types'
import { useStore } from '../store'
import { whole } from './benchNames'
import { FgoEditor } from './FgoEditor'
import { FgoResultCard } from './FgoResult'
import { usePair } from './usePair'

/** The build test of a Servant: one turn of three cards, with the skills used in it. */
export function FgoBenchOpen({
  character,
  bench
}: {
  character: Character
  bench: FgoBench
}): React.JSX.Element {
  const start = useMemo(() => startFgo(bench), [bench])
  const id = `fgo:${character.id}`
  const saved = useStore().settings?.fgoBench?.[id]
  const [pair, change] = usePair<FgoPair>(saved, { a: start, b: start }, (now) => ({
    fgoBench: { [id]: now }
  }))
  const [side, setSide] = useState<'a' | 'b'>('a')
  const other = side === 'a' ? 'b' : 'a'
  const b = pair[side]
  const edit = (part: Partial<FgoBuild>): void =>
    change((p) => ({ ...p, [side]: { ...p[side], ...part } }))
  const now = useMemo(() => calculateFgo(bench, b), [bench, b])
  const than = useMemo(() => calculateFgo(bench, pair[other]), [bench, pair, other])
  return (
    <>
      <div className="bench-in">
        <div className="bench-edit">
          <div className="bench-starts">
            <button type="button" onClick={() => edit(start)}>
              Start again
            </button>
            <button
              type="button"
              onClick={() =>
                edit({
                  level: bench.lvMax,
                  fouAtk: 2000,
                  fouHp: 2000,
                  npLevel: 5,
                  skills: bench.skills.map(() => 10),
                  versions: bench.skills.map((v) => v.length - 1),
                  appends: bench.appends.map(() => 10),
                  ceMax: true,
                  ceLevel: bench.ces.find((c) => c.id === b.ce)?.levels ?? 1
                })
              }
            >
              Everything at maximum
            </button>
          </div>
          <FgoEditor bench={bench} b={b} edit={edit} />
        </div>
        <FgoResultCard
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
        <span>Damage in the turn</span>
        <b>{whole(now.total)}</b>
      </div>
    </>
  )
}
