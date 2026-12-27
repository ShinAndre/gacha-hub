import {
  ceOf,
  effectsOf,
  ENEMY_ATTRIBUTES,
  ENEMY_CLASSES,
  FGO_TEAM,
  FGO_TURN,
  meets,
  npOf,
  sourcesOf,
  traitsFor,
  type FgoBench,
  type FgoBuild,
  type FgoGiven,
  type FgoNp,
  type FgoPlay,
  type FgoSource
} from '../../../shared/fgo-bench'
import { toImgUrl } from '../../../shared/imgUrl'
import { Amount, Pick } from './BenchControls'
import { share } from './benchNames'
import { CARD_NAMES, gives, PLAY_NAMES, TEAM_NAMES, traitName } from './fgoNames'
import { Switch } from './Switch'

interface Part {
  bench: FgoBench
  b: FgoBuild
  edit: (part: Partial<FgoBuild>) => void
}

/** All that can be changed of a Servant and of the turn. */
export function FgoEditor(part: Part): React.JSX.Element {
  return (
    <>
      <Gear {...part} />
      <Skills {...part} />
      <Turn {...part} />
      <Enemy {...part} />
      <Team {...part} />
      <Bonuses {...part} />
    </>
  )
}

const replaced = <T,>(list: T[], i: number, value: T): T[] =>
  list.map((v, at) => (at === i ? value : v))
const upTo = (n: number, name: (i: number) => string, from = 1): { id: string; name: string }[] =>
  Array.from({ length: n - from + 1 }, (_, i) => ({ id: String(i + from), name: name(i + from) }))

/** The strengthened versions of one Noble Phantasm have the same name. */
function npName(np: FgoNp, all: FgoNp[]): string {
  const versions = all.filter((o) => o.name === np.name && o.card === np.card).length
  const which = versions > 1 ? `, ${np.version === 1 ? 'as it begins' : `strengthened`}` : ''
  const count = versions > 2 && np.version > 1 ? ` ${np.version - 1}` : ''
  return `${np.name} (${CARD_NAMES[np.card]}${which}${count})`
}

function Gear({ bench, b, edit }: Part): React.JSX.Element {
  const ce = ceOf(bench, b)
  const np = npOf(bench, b)
  return (
    <fieldset className="bench-box">
      <legend>Servant and Craft Essence</legend>
      <div className="bench-cone">
        {ce?.icon && <img src={toImgUrl(ce.icon)} alt="" />}
        <Pick
          label="Craft Essence"
          value={b.ce || 'none'}
          options={[
            { id: 'none', name: 'None' },
            ...bench.ces.map((c) => ({ id: c.id, name: c.name, group: `${c.rarity}★` }))
          ]}
          onPick={(id) => {
            const next = bench.ces.find((c) => c.id === id)
            edit({
              ce: next?.id ?? '',
              ceLevel: next?.levels ?? 1,
              ceMax: Boolean(next && next.rarity < 5)
            })
          }}
        />
        {ce && (
          <Amount
            label="Its level"
            value={b.ceLevel}
            min={1}
            max={ce.levels}
            onChange={(n) => edit({ ceLevel: Math.round(n) })}
          />
        )}
      </div>
      {ce && JSON.stringify(ce.normal) !== JSON.stringify(ce.max) && (
        <div className="bench-checks">
          <label>
            <input
              type="checkbox"
              checked={b.ceMax}
              onChange={(e) => edit({ ceMax: e.target.checked })}
            />
            <span>Craft Essence limit broken to the maximum</span>
          </label>
        </div>
      )}
      <div className="bench-grid">
        <Amount
          label="Servant level"
          value={b.level}
          min={1}
          max={Math.min(120, bench.atk.length)}
          onChange={(n) => edit({ level: Math.round(n) })}
        />
        <Amount
          label="ATK from Fous"
          value={b.fouAtk}
          max={2000}
          onChange={(n) => edit({ fouAtk: Math.round(n) })}
        />
        <Amount
          label="HP from Fous"
          value={b.fouHp}
          max={2000}
          onChange={(n) => edit({ fouHp: Math.round(n) })}
        />
      </div>
      {np && (
        <>
          {bench.nps.length > 1 && (
            <Pick
              label="Noble Phantasm"
              value={np.id}
              options={bench.nps.map((n) => ({ id: n.id, name: npName(n, bench.nps) }))}
              onPick={(id) => edit({ np: id })}
            />
          )}
          <Switch
            label="Noble Phantasm level"
            className="bench-switch"
            items={['NP1', 'NP2', 'NP3', 'NP4', 'NP5']}
            selected={b.npLevel - 1}
            onSelect={(i) => edit({ npLevel: i + 1 })}
          />
        </>
      )}
    </fieldset>
  )
}

function Skills({ bench, b, edit }: Part): React.JSX.Element {
  return (
    <fieldset className="bench-box">
      <legend>Skills used in this turn</legend>
      <div className="bench-grid">
        {bench.skills.map((versions, i) => {
          const skill = versions[Math.min(b.versions[i] ?? 0, versions.length - 1)]
          const options = [...new Set(skill.effects.flatMap((e) => e.pick ?? []))].sort()
          return (
            <div key={skill.slot} className="bench-skill">
              {versions.length > 1 && (
                <Pick
                  label={`Skill ${skill.slot}`}
                  value={String(b.versions[i] ?? versions.length - 1)}
                  options={versions.map((v, n) => ({ id: String(n), name: v.name }))}
                  onPick={(n) => edit({ versions: replaced(b.versions, i, Number(n)) })}
                />
              )}
              <Pick
                label={versions.length > 1 ? 'Level' : `Skill ${skill.slot}: ${skill.name}`}
                value={String(b.skills[i])}
                options={upTo(10, (n) => (n ? `Level ${n}` : 'Not used'), 0)}
                onPick={(n) => edit({ skills: replaced(b.skills, i, Number(n)) })}
              />
              {options.length > 0 && (
                <Pick
                  label="Effect chosen"
                  value={String(b.picks[i] ?? 0)}
                  options={options.map((o) => ({
                    id: String(o),
                    name: skill.effects
                      .filter((e) => e.pick === o)
                      .map((e) => gives(e, e.values.at(-1)![0]))
                      .join(', ')
                  }))}
                  onPick={(n) => edit({ picks: replaced(b.picks, i, Number(n)) })}
                />
              )}
            </div>
          )
        })}
      </div>
      {bench.appends.length > 0 && (
        <>
          <h4>Append skills</h4>
          <div className="bench-grid">
            {bench.appends.map((a, i) => (
              <Pick
                key={a.slot}
                label={a.name}
                value={String(b.appends[i])}
                options={upTo(10, (n) => (n ? `Level ${n}` : 'Locked'), 0)}
                onPick={(n) => edit({ appends: replaced(b.appends, i, Number(n)) })}
              />
            ))}
          </div>
        </>
      )}
    </fieldset>
  )
}

function Turn({ bench, b, edit }: Part): React.JSX.Element {
  const np = npOf(bench, b)
  const damage = b.turn.includes('np') ? np?.damage : undefined
  return (
    <fieldset className="bench-box">
      <legend>Cards of the turn</legend>
      <div className="bench-grid">
        {b.turn.map((play, i) => (
          <Pick
            key={i}
            label={['First card', 'Second card', 'Third card'][i]}
            value={play}
            options={FGO_TURN.filter(
              (p) => p !== 'np' || (np && (play === 'np' || !b.turn.includes('np')))
            ).map((p) => ({ id: p, name: PLAY_NAMES[p] }))}
            onPick={(p) => edit({ turn: replaced(b.turn, i, p as FgoPlay) })}
          />
        ))}
        <Pick
          label="Overcharge"
          value={String(b.overcharge)}
          options={upTo(5, (n) => `${n * 100}%`)}
          onPick={(n) => edit({ overcharge: Number(n) })}
        />
        <Amount
          label="Chance of a critical hit"
          unit="%"
          value={Number((b.critChance * 100).toFixed(1))}
          max={100}
          onChange={(n) => edit({ critChance: n / 100 })}
        />
        {damage?.each && (
          <Amount
            label={`${damage.each.name} (up to ${damage.each.most})`}
            value={b.count}
            max={damage.each.most}
            onChange={(n) => edit({ count: Math.round(n) })}
          />
        )}
        {damage?.lowHp && (
          <Amount
            label="Own HP left"
            unit="%"
            value={Math.round(b.hpLeft * 100)}
            max={100}
            onChange={(n) => edit({ hpLeft: n / 100 })}
          />
        )}
      </div>
      <p className="bench-dim">
        Three cards of this Servant add the Extra Attack. The deck has{' '}
        {(['quick', 'arts', 'buster'] as const)
          .map((c) => `${bench.deck.filter((d) => d === c).length} ${CARD_NAMES[c]}`)
          .join(', ')}
        .
      </p>
    </fieldset>
  )
}

function Enemy({ bench, b, edit }: Part): React.JSX.Element {
  const traits = traitsFor(bench, b)
  const times = (n: number | undefined): string => `×${n ?? 1}`
  return (
    <fieldset className="bench-box">
      <legend>Enemy</legend>
      <div className="bench-grid">
        <Pick
          label="Class"
          value={b.enemyClass}
          options={ENEMY_CLASSES.map((c) => ({
            id: c,
            name: `${traitName(c)} (${times(bench.classes[c])})`
          }))}
          onPick={(enemyClass) => edit({ enemyClass })}
        />
        <Pick
          label="Attribute"
          value={b.enemyAttribute}
          options={ENEMY_ATTRIBUTES.map((a) => ({
            id: a,
            name: `${traitName(a)} (${times(bench.attributes[a])})`
          }))}
          onPick={(enemyAttribute) => edit({ enemyAttribute })}
        />
        <Pick
          label="Enemies"
          value={String(b.enemies)}
          options={upTo(6, String)}
          onPick={(n) => edit({ enemies: Number(n) })}
        />
      </div>
      {traits.length > 0 && (
        <>
          <h4>The enemy is, or has</h4>
          <div className="bench-checks">
            {traits.map((t) => (
              <label key={t}>
                <input
                  type="checkbox"
                  checked={b.enemyTraits.includes(t)}
                  onChange={(e) =>
                    edit({
                      enemyTraits: e.target.checked
                        ? [...b.enemyTraits, t]
                        : b.enemyTraits.filter((o) => o !== t)
                    })
                  }
                />
                <span>{traitName(t)}</span>
              </label>
            ))}
          </div>
        </>
      )}
    </fieldset>
  )
}

function Team({ b, edit }: Part): React.JSX.Element {
  return (
    <fieldset className="bench-box">
      <legend>What the team adds</legend>
      <div className="bench-grid bench-small">
        {FGO_TEAM.map((t) => (
          <Amount
            key={t}
            label={TEAM_NAMES[t]}
            unit="%"
            max={1000}
            value={Number(((b.team[t] ?? 0) * 100).toFixed(2))}
            onChange={(n) => edit({ team: { ...b.team, [t]: n / 100 } })}
          />
        ))}
      </div>
    </fieldset>
  )
}

/** The effects of one source that hold together: those of a condition have a switch of their own. */
function rows(given: FgoGiven[]): { from: FgoSource; when?: string; list: FgoGiven[] }[] {
  const out: { from: FgoSource; when?: string; list: FgoGiven[] }[] = []
  for (const g of given) {
    const row = out.find((r) => r.from === g.from && r.when === g.effect.when)
    if (row) row.list.push(g)
    else out.push({ from: g.from, when: g.effect.when, list: [g] })
  }
  return out
}

function Bonuses({ bench, b, edit }: Part): React.JSX.Element {
  const list = rows(effectsOf(bench, b))
  const left = sourcesOf(bench, b).flatMap(({ from }) =>
    from.left.map((text) => ({ from: from.name, text }))
  )
  const damage = b.turn.includes('np') ? npOf(bench, b)?.damage : undefined
  return (
    <fieldset className="bench-box">
      <legend>Bonuses in the turn</legend>
      <p className="bench-dim">
        From the data of the game. Those that need something special start switched off; those
        against a trait count only when the enemy has it.
      </p>
      {damage?.extra && (
        <p className="bench-dim">
          The Noble Phantasm deals ×
          {damage.extra.values[Math.min(b.overcharge, damage.extra.values.length) - 1]} damage
          against {damage.extra.traits.map(traitName).join(damage.extra.all ? ' and ' : ' or ')}
          {meets(b, damage.extra.traits, damage.extra.all)
            ? ', as this enemy.'
            : ', which this enemy is not.'}
        </p>
      )}
      <ul className="bench-bonuses">
        {list.map((r) => (
          <li key={r.list[0].effect.id}>
            <label>
              <input
                type="checkbox"
                checked={r.list.some((g) => g.on)}
                onChange={(e) =>
                  edit({
                    on: {
                      ...b.on,
                      ...Object.fromEntries(r.list.map((g) => [g.effect.id, e.target.checked]))
                    }
                  })
                }
              />
              <span>
                <b>{r.from.name}</b> {r.when ? `Only ${r.when}.` : r.from.text}
              </span>
            </label>
            <div className="bench-gives">
              {r.list.map(({ effect: e, value }) => (
                <span key={e.id}>
                  {gives(e, value)}
                  {e.chance && ` (${share(e.chance).replace('.0', '')} chance)`}
                  {e.vs && !meets(b, e.vs.traits, e.vs.all) && <em> not this enemy</em>}
                </span>
              ))}
            </div>
          </li>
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
