import { useId } from 'react'
import {
  bonusesFor,
  leftOf,
  sentence,
  type Bench,
  type BenchBuild,
  type BenchGiven,
  type BenchLevel,
  type BenchResult,
  type BenchSlot,
  type BenchStat
} from '../../../shared/bench'
import { toImgUrl } from '../../../shared/imgUrl'
import {
  added,
  elementName,
  fieldName,
  isFlat,
  KIND_NAMES,
  LEVEL_NAMES,
  share,
  SLOT_NAMES,
  STAT_NAMES,
  statValue,
  TOTAL_NAMES
} from './benchNames'
import { Switch } from './Switch'

type Edit = (part: Partial<BenchBuild>) => void
interface Part {
  bench: Bench
  b: BenchBuild
  edit: Edit
}

/** All that can be changed of a build and of the fight. */
export function BenchEditor({
  result,
  ...part
}: Part & { result: BenchResult }): React.JSX.Element {
  return (
    <>
      <Gear {...part} />
      <Substats {...part} />
      <Levels {...part} />
      <Fight {...part} />
      <Bonuses {...part} result={result} />
    </>
  )
}

function Pick({
  label,
  value,
  options,
  onPick
}: {
  label: string
  value: string
  options: { id: string; name: string; group?: string }[]
  onPick: (id: string) => void
}): React.JSX.Element {
  const groups = [...new Set(options.map((o) => o.group))]
  const known = options.some((o) => o.id === value)
  const list = (group?: string): React.JSX.Element[] =>
    options
      .filter((o) => o.group === group)
      .map((o) => (
        <option key={o.id} value={o.id}>
          {o.name}
        </option>
      ))
  return (
    <label className="bench-field">
      <span>{label}</span>
      <select value={known ? value : ''} onChange={(e) => onPick(e.target.value)}>
        {!known && <option value="">None</option>}
        {groups.map((g) =>
          g ? (
            <optgroup key={g} label={g}>
              {list(g)}
            </optgroup>
          ) : (
            list(g)
          )
        )}
      </select>
    </label>
  )
}

/** A number typed in; what is out of the limits is brought back to them. */
function Amount({
  label,
  value,
  min = 0,
  max,
  unit,
  onChange
}: {
  label: string
  value: number
  min?: number
  max: number
  unit?: string
  onChange: (n: number) => void
}): React.JSX.Element {
  return (
    <label className="bench-field">
      <span>{label}</span>
      <span className="bench-amount">
        <input
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          value={value}
          onChange={(e) => {
            const n = Number(e.target.value)
            if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)))
          }}
        />
        {unit}
      </span>
    </label>
  )
}

function Stepper({
  label,
  less,
  more,
  value,
  onLess,
  onMore
}: {
  label: string
  less: string
  more: string
  value: string
  /** missing when it cannot go further */
  onLess?: () => void
  onMore?: () => void
}): React.JSX.Element {
  const id = useId()
  return (
    <div className="bench-step" role="group" aria-labelledby={id}>
      <span id={id}>{label}</span>
      <button type="button" aria-label={less} disabled={!onLess} onClick={onLess}>
        −
      </button>
      <output>{value}</output>
      <button type="button" aria-label={more} disabled={!onMore} onClick={onMore}>
        +
      </button>
    </div>
  )
}

function Gear({ bench, b, edit }: Part): React.JSX.Element {
  const cone = bench.cones.find((c) => c.id === b.cone)
  const cavern = bench.sets.filter((s) => !s.planar)
  const [first, second] = b.sets
  const mainSlots: BenchSlot[] = ['body', 'feet', 'sphere', 'rope']
  return (
    <fieldset className="bench-box">
      <legend>Light Cone and relics</legend>
      <div className="bench-cone">
        {cone && <img src={toImgUrl(cone.icon)} alt="" />}
        <Pick
          label="Light Cone"
          value={b.cone}
          options={bench.cones.map((c) => ({ id: c.id, name: c.name, group: `${c.rarity}★` }))}
          onPick={(id) => {
            const rarity = bench.cones.find((c) => c.id === id)?.rarity ?? 5
            edit({ cone: id, rank: rarity < 5 ? 5 : 1, coneLevel: 80, coneAscension: undefined })
          }}
        />
        <Pick
          label="Superimposition"
          value={String(b.rank)}
          options={[1, 2, 3, 4, 5].map((r) => ({ id: String(r), name: `S${r}` }))}
          onPick={(r) => edit({ rank: Number(r) })}
        />
      </div>
      <div className="bench-grid">
        <Pick
          label="Relic set, first 2 pieces"
          value={first}
          options={cavern}
          onPick={(id) => edit({ sets: first === second ? [id, id] : [id, second] })}
        />
        <Pick
          label="Relic set, other 2 pieces"
          value={second}
          options={cavern}
          onPick={(id) => edit({ sets: [first, id] })}
        />
        <Pick
          label="Planar set"
          value={b.planar}
          options={bench.sets.filter((s) => s.planar)}
          onPick={(planar) => edit({ planar })}
        />
        {mainSlots.map((slot) => (
          <Pick
            key={slot}
            label={`${SLOT_NAMES[slot]}, main stat`}
            value={b.mains[slot]}
            options={bench.mains[slot].map((m) => ({ id: m.field, name: fieldName(m.field) }))}
            onPick={(field) =>
              edit({
                mains: { ...b.mains, [slot]: field },
                mainValues: Object.fromEntries(
                  Object.entries(b.mainValues).filter(([s]) => s !== slot)
                )
              })
            }
          />
        ))}
      </div>
    </fieldset>
  )
}

function Substats({ bench, b, edit }: Part): React.JSX.Element {
  const set = (field: string, value: number): void =>
    edit({ subs: { ...b.subs, [field]: Math.max(0, Number(value.toFixed(6))) } })
  return (
    <fieldset className="bench-box">
      <legend>Substats, all six pieces together</legend>
      <p className="bench-dim">Each press is one average roll of a 5★ relic.</p>
      <div className="bench-steps">
        {bench.subs.map(({ field, stat, middle }) => {
          const value = b.subs[field] ?? 0
          const name = fieldName(field)
          return (
            <Stepper
              key={field}
              label={name}
              less={`One roll less of ${name}`}
              more={`One roll more of ${name}`}
              value={isFlat(stat) ? value.toFixed(stat === 'spd' ? 1 : 0) : share(value)}
              onLess={value > 0 ? () => set(field, value - middle) : undefined}
              onMore={() => set(field, value + middle)}
            />
          )
        })}
      </div>
    </fieldset>
  )
}

function Levels({ bench, b, edit }: Part): React.JSX.Element {
  const used = (['basic', 'skill', 'ult', 'talent', 'memo'] as BenchLevel[]).filter((l) =>
    bench.points.some((p) => p.level === l)
  )
  const top: Record<BenchLevel, number> = { basic: 6, skill: 10, ult: 10, talent: 10, memo: 6 }
  return (
    <fieldset className="bench-box">
      <legend>Levels, traces and Eidolons</legend>
      <div className="bench-grid">
        <Amount
          label="Character level"
          value={b.level}
          min={1}
          max={80}
          onChange={(n) => edit({ level: Math.round(n), ascension: undefined })}
        />
        <Amount
          label="Light Cone level"
          value={b.coneLevel}
          min={1}
          max={80}
          onChange={(n) => edit({ coneLevel: Math.round(n), coneAscension: undefined })}
        />
        {used.map((l) => (
          <Amount
            key={l}
            label={`${LEVEL_NAMES[l]} level`}
            value={b.levels[l]}
            min={1}
            max={top[l]}
            onChange={(n) => edit({ levels: { ...b.levels, [l]: Math.round(n) } })}
          />
        ))}
      </div>
      <p className="bench-dim">The levels Eidolons 3 and 5 add are counted apart.</p>
      <Switch
        label="Eidolon"
        className="bench-switch"
        items={['E0', 'E1', 'E2', 'E3', 'E4', 'E5', 'E6']}
        selected={b.eidolon}
        onSelect={(eidolon) => edit({ eidolon })}
      />
      <details>
        <summary>
          Traces unlocked: {bench.traces.length - b.locked.length} of {bench.traces.length}
        </summary>
        <div className="bench-checks">
          {bench.traces.map((t) => (
            <label key={t.id}>
              <input
                type="checkbox"
                checked={!b.locked.includes(t.id)}
                onChange={(e) =>
                  edit({
                    locked: e.target.checked
                      ? b.locked.filter((id) => id !== t.id)
                      : [...b.locked, t.id]
                  })
                }
              />
              <span>
                {t.name}
                {t.adds.map((a) => ` ${STAT_NAMES[a.stat]} ${added(a.stat, a.value)}`).join(',')}
              </span>
            </label>
          ))}
        </div>
      </details>
    </fieldset>
  )
}

const TEAM: BenchStat[] = ['atkP', 'dmg', 'cr', 'cd', 'spdP', 'be', 'pen', 'shred', 'vuln']

function Fight({ bench, b, edit }: Part): React.JSX.Element {
  return (
    <fieldset className="bench-box">
      <legend>Fight</legend>
      <div className="bench-grid">
        <Pick
          label="Enemies"
          value={String(b.enemies)}
          options={[1, 2, 3, 4, 5].map((n) => ({ id: String(n), name: String(n) }))}
          onPick={(n) => edit({ enemies: Number(n) })}
        />
        <Amount
          label="Level of the enemies"
          value={b.enemyLevel}
          min={1}
          max={120}
          onChange={(n) => edit({ enemyLevel: Math.round(n) })}
        />
        <Amount
          label="Toughness of the main enemy"
          value={b.toughness}
          min={10}
          max={1000}
          onChange={(toughness) => edit({ toughness })}
        />
      </div>
      <div className="bench-checks">
        <label>
          <input
            type="checkbox"
            checked={b.weak}
            onChange={(e) => edit({ weak: e.target.checked })}
          />
          <span>Enemies weak to {elementName(bench.element)}</span>
        </label>
        <label>
          <input
            type="checkbox"
            checked={b.broken}
            onChange={(e) => edit({ broken: e.target.checked })}
          />
          <span>Weakness already broken</span>
        </label>
      </div>
      {bench.moves.length > 0 && (
        <>
          <h4>What is used in a round</h4>
          <div className="bench-steps">
            <Stepper
              label="Turns in the round"
              less="One turn less"
              more="One turn more"
              value={String(b.turns)}
              onLess={b.turns > 1 ? () => edit({ turns: b.turns - 1 }) : undefined}
              onMore={b.turns < 20 ? () => edit({ turns: b.turns + 1 }) : undefined}
            />
            {bench.moves.map((m) => {
              const n = b.uses[m.id] ?? 0
              const set = (to: number) => (): void => edit({ uses: { ...b.uses, [m.id]: to } })
              return (
                <Stepper
                  key={m.id}
                  label={`${m.name} (${m.type})`}
                  less={`Use ${m.name} once less`}
                  more={`Use ${m.name} once more`}
                  value={String(n)}
                  onLess={n > 0 ? set(Math.max(0, n - 1)) : undefined}
                  onMore={n < 99 ? set(n + 1) : undefined}
                />
              )
            })}
          </div>
        </>
      )}
      <h4>What the team adds</h4>
      <div className="bench-grid bench-small">
        {TEAM.map((stat) => (
          <Amount
            key={stat}
            label={STAT_NAMES[stat]}
            unit="%"
            max={1000}
            value={Number(((b.team[stat] ?? 0) * 100).toFixed(2))}
            onChange={(n) => edit({ team: { ...b.team, [stat]: n / 100 } })}
          />
        ))}
      </div>
    </fieldset>
  )
}

/** The bonuses that one sentence gives, switched on and off together. */
interface Said {
  from: string
  text: string
  list: BenchGiven[]
}
function said(given: BenchGiven[]): Said[] {
  const out: Said[] = []
  for (const g of given) {
    const text = sentence(g.bonus, g.level)
    const last = out.at(-1)
    if (last && last.from === g.from && last.text === text) last.list.push(g)
    else out.push({ from: g.from, text, list: [g] })
  }
  return out
}

function Bonuses({ bench, b, edit, result }: Part & { result: BenchResult }): React.JSX.Element {
  const list = said(bonusesFor(bench, b))
  const left = leftOf(bench, b)
  return (
    <fieldset className="bench-box">
      <legend>Bonuses in the fight</legend>
      <p className="bench-dim">
        Read from the texts of the game and counted as at their best. Switch off those that do not
        apply; those meant for another ally start switched off.
      </p>
      <ul className="bench-bonuses">
        {list.map((s) => (
          <Bonus key={s.list[0].bonus.id} said={s} b={b} edit={edit} result={result} />
        ))}
      </ul>
      {left.length > 0 && (
        <details>
          <summary>Not counted: {left.length}</summary>
          <ul className="bench-left">
            {left.map((l, i) => (
              <li key={i}>
                <b>{l.from}</b> {l.text}
              </li>
            ))}
          </ul>
        </details>
      )}
    </fieldset>
  )
}

function Bonus({
  said: { from, text, list },
  b,
  edit,
  result
}: {
  said: Said
  b: BenchBuild
  edit: Edit
  result: BenchResult
}): React.JSX.Element {
  const most = Math.max(...list.map((g) => g.bonus.most))
  const asked = Math.max(...list.map((g) => b.counts[g.bonus.id] ?? g.bonus.start))
  const set = (n: number): void =>
    edit({
      counts: {
        ...b.counts,
        ...Object.fromEntries(list.map((g) => [g.bonus.id, Math.min(n, g.bonus.most)]))
      }
    })
  const unmet = list.find(({ bonus }) => asked > 0 && bonus.need && !result.counted.get(bonus.id))
    ?.bonus.need
  return (
    <li>
      <label>
        <input
          type="checkbox"
          checked={asked > 0}
          onChange={(e) => set(e.target.checked ? most : 0)}
        />
        <span>
          <b>{from}</b> {text}
        </span>
      </label>
      <div className="bench-gives">
        {list.map(({ bonus, value }) => {
          const each = bonus.of
            ? `${added(bonus.stat, Math.min(value * result.menu[bonus.of], bonus.max ?? Infinity))}`
            : added(bonus.stat, value)
          return (
            <span key={bonus.id}>
              {STAT_NAMES[bonus.stat]} {each}
              {bonus.only && ` for ${bonus.only.map((k) => KIND_NAMES[k]).join(', ')}`}
            </span>
          )
        })}
        {most > 1 && asked > 0 && (
          <Stepper
            label="Times"
            less="Once less"
            more="Once more"
            value={`${asked} of ${most}`}
            onLess={asked > 1 ? () => set(asked - 1) : undefined}
            onMore={asked < most ? () => set(asked + 1) : undefined}
          />
        )}
        {unmet && (
          <em>
            Needs {TOTAL_NAMES[unmet.stat]} {statValue(unmet.stat, unmet.min)}
          </em>
        )}
      </div>
    </li>
  )
}
