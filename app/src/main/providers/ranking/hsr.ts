import {
  BENCH_SLOTS,
  bonusesFor,
  calculate,
  superBreakOf,
  type Bench,
  type BenchBuild,
  type BenchStat
} from '../../../shared/bench'
import { startBuild } from '../../../shared/bench-start'
import { BENCH_FILES, hsrBench, type BenchFiles } from '../bench/hsr'
import { parseCharacters } from '../hsr/characters'
import type { Scored } from './calculated'
import { CARES, DOUBTS, HELPS, PLANS, RELEASED, type Help } from './hsr-kits'

/** The same help for everybody, so that no stat is worth too much. */
const TEAM: Partial<Record<BenchStat, number>> = {
  atkP: 0.5,
  dmg: 0.5,
  cd: 0.5,
  cr: 0.1,
  vuln: 0.2,
  pen: 0.1,
  spd: 10
}
/** In a team of Elation the others raise Elation; the damage they raise counts only for what is not Elation DMG. */
const ELATION_TEAM: typeof TEAM = { ...TEAM, elation: 0.4 }
const ROLLS = 24
const MOST_ROLLS = 8
/** Enemies the damage is measured on; the three count the same. */
const ENEMIES = [1, 3, 5]
/** Share of the time an enemy stays broken in a team made for it. */
const BROKEN = 0.6
/** What a year of age is worth, as a share of the contribution. */
const AGE = 0.15
/** Energy a turn gives, and that an Ultimate gives back. */
const TURN_ENERGY = 32
const BACK = 5

/** How much of the time a bonus is there, as its sentence says. */
export function partOf(text: string): number {
  if (/defeat|fatal|kill|knocked down/i.test(text)) return 0
  if (
    /first (?:attack|turn|ATK)|end of the first|until th|(?:the|its|their|his|her) next (?:attack|Basic|Skill|Ultimate|ATK)|next time/i.test(
      text
    )
  )
    return 0.25
  if (
    /uses? (?:his |her |their |its |the )?Ultimate|Ultimate is used/i.test(text) &&
    /for 1 turn/.test(text)
  )
    return 0.4
  return 1
}

/** The damage over time of a move becomes a move of its own: it is dealt more times than the move is used. */
const withDots = (bench: Bench): Bench => ({
  ...bench,
  moves: bench.moves.flatMap((m) => {
    const dots = m.hits.filter((h) => h.kind === 'dot')
    if (dots.length === 0) return [m]
    return [
      { ...m, hits: m.hits.filter((h) => h.kind !== 'dot') },
      { ...m, id: `${m.id}.dot`, hits: dots }
    ]
  })
})

function usesFor(
  bench: Bench,
  b: BenchBuild,
  planned = PLANS[bench.characterId]
): BenchBuild['uses'] {
  if (planned?.uses) return planned.uses
  const uses = { ...b.uses }
  const ult = bench.moves.find((m) => m.kind === 'ult' && uses[m.id])
  if (ult && bench.energy >= 60)
    uses[ult.id] = Math.min(b.turns, (b.turns * TURN_ENERGY) / (bench.energy - BACK))
  // enemies act a little less often than who is tested
  for (const m of bench.moves) if (m.id.endsWith('.dot')) uses[m.id] = b.turns * 0.85
  // Aha acts a little less often too
  for (const m of bench.moves) if (m.kind === 'elation' && uses[m.id]) uses[m.id] = b.turns * 0.9
  return uses
}

function countsFor(bench: Bench): BenchBuild['counts'] {
  const counts: BenchBuild['counts'] = {}
  const parts = [
    ...bench.talents,
    ...bench.traces,
    ...bench.cones,
    ...bench.sets.flatMap((s) => [s.two, ...(s.four ? [s.four] : [])])
  ]
  const own = PLANS[bench.characterId]?.part ?? []
  for (const { bonuses } of parts)
    for (const x of bonuses) {
      const part = own.find(([r]) => r.test(x.text))?.[1] ?? partOf(x.text)
      if (part !== 1) counts[x.id] = x.start * part
    }
  return counts
}

/** Damage in 100 of action value, over all the numbers of enemies. */
export function damageOf(bench: Bench, b: BenchBuild, help: Help = {}): number {
  const special = PLANS[bench.characterId]?.superBreak
  let product = 1
  for (const enemies of ENEMIES) {
    const build = { ...b, enemies }
    const r = calculate(bench, build)
    let total = r.perCycle
    const near = Math.min(2, enemies - 1)
    const rounds = r.fight.spd / 100 / b.turns
    if (special) {
      const toughness = special.main + special.others * near
      const uses = b.uses[special.move] ?? 0
      const by = special.by + (help.superBreak ?? 0)
      total += superBreakOf(bench, build, r, toughness) * by * uses * BROKEN * rounds
    }
    product *= Math.max(1, total * (1 + (help.team?.final ?? 0)))
  }
  return Math.cbrt(product)
}

/** The best equipment, by trying every piece until none helps. */
export function equip(bench: Bench, worth: (b: BenchBuild) => number): BenchBuild {
  let b: BenchBuild = { ...startBuild(bench), team: bench.elation ? ELATION_TEAM : TEAM }
  b = { ...b, counts: countsFor(bench), uses: usesFor(bench, b) }
  let top = worth(b)
  const attempt = (next: BenchBuild): void => {
    const value = worth(next)
    if (value > top * 1.0001) [top, b] = [value, next]
  }
  const middle = new Map(bench.subs.map((s) => [s.field, s.middle]))
  const rolled = (fields: string[]): BenchBuild['subs'] => {
    const subs: BenchBuild['subs'] = {}
    for (const f of fields) subs[f] = (subs[f] ?? 0) + middle.get(f)!
    return subs
  }
  for (let round = 0; round < 4; round++) {
    const before = top
    for (const c of bench.cones) attempt({ ...b, cone: c.id, rank: c.rarity < 5 ? 5 : 1 })
    for (const s of bench.sets)
      attempt(s.planar ? { ...b, planar: s.id } : { ...b, sets: [s.id, s.id] })
    for (const slot of BENCH_SLOTS)
      for (const m of bench.mains[slot]) attempt({ ...b, mains: { ...b.mains, [slot]: m.field } })
    let fields: string[] = []
    while (fields.length < ROLLS) {
      const tries = bench.subs
        .filter((s) => fields.filter((f) => f === s.field).length < MOST_ROLLS)
        .map((s) => {
          const next = [...fields, ...Array<string>(4).fill(s.field)]
          return { next, value: worth({ ...b, subs: rolled(next) }) }
        })
      fields = tries.reduce((x, y) => (y.value > x.value ? y : x)).next
    }
    attempt({ ...b, subs: rolled(fields) })
    if (top < before * 1.001) break
  }
  return b
}

/** Healing and shields in 100 of action value. */
function careOf(bench: Bench, b: BenchBuild): number {
  const care = CARES[bench.characterId]
  const { fight } = calculate(bench, b)
  const healing =
    1 +
    bench.traces
      .flatMap((t) => t.adds)
      .filter((a) => a.stat === 'heal')
      .reduce((n, a) => n + a.value, 0) +
    (bench.mains.body.find((m) => m.field === b.mains.body)?.add?.stat === 'heal'
      ? (b.mainValues.body ?? bench.mains.body.find((m) => m.field === b.mains.body)!.value)
      : 0) +
    bonusesFor(bench, b)
      .filter((x) => x.bonus.stat === 'heal')
      .reduce((n, x) => n + x.value * (b.counts[x.bonus.id] ?? x.bonus.start), 0)
  const given = care.gives.reduce(
    (n, [share, plus, times]) => n + (share * fight[care.of] + plus) * times,
    0
  )
  // most of it follows the turns of the others: speed helps, but only up to a point
  return ((given * (care.of === 'def' ? 1 : healing)) / b.turns) * Math.min(1.6, fight.spd / 100)
}

interface Tested {
  bench: Bench
  build: BenchBuild
  damage: number
}

/** How much a team mate raises the damage of who is tested: 0.5 is half as much again. */
function raised({ bench, build, damage }: Tested, help: Help): number {
  const team: BenchBuild['team'] = { ...build.team }
  for (const [stat, value] of Object.entries(help.team ?? {}) as [BenchStat, number][])
    team[stat] = (team[stat] ?? 0) + value
  const counts = { ...build.counts }
  if (help.ascends)
    for (const t of bench.talents)
      if (t.name.startsWith('Faces of Elation')) for (const x of t.bonuses) counts[x.id] = x.most
  const now = damageOf(bench, { ...build, team, counts }, help)
  let more = now / damage
  const { moves } = calculate(bench, { ...build, enemies: 3 })
  const all = moves.reduce((n, m) => n + m.uses * m.all, 0) || 1
  for (const { stat, value, kinds } of help.only ?? []) {
    const part =
      moves.filter((m) => kinds.includes(m.move.kind)).reduce((n, m) => n + m.uses * m.all, 0) / all
    if (stat === 'final') {
      more *= 1 + part * value
      continue
    }
    const special = damageOf(
      bench,
      { ...build, counts, team: { ...team, [stat]: (team[stat] ?? 0) + value } },
      help
    )
    more *= 1 + part * (special / now - 1)
  }
  return more * (1 + (help.turns ?? 0)) - 1
}

export type RankedRole = 'DPS' | 'Support' | 'Healing and shields'
export interface Ranked {
  id: string
  role: RankedRole
  /** what the order is made with; only to compare within a role */
  score: number
  damage: number
  help: number
  care: number
}

const YEAR = 365 * 24 * 3_600_000
const releases = new Map(
  Object.entries(RELEASED).flatMap(([month, ids]) =>
    ids.split(' ').map((id) => [id, Date.parse(`${month}-01`)] as const)
  )
)
const NEWEST = Math.max(...releases.values())
const agePenalty = (id: string): number => (AGE * (NEWEST - (releases.get(id) ?? NEWEST))) / YEAR

/** Supports and healers by Path, and those whose Path does not tell. */
const ROLE_OF: Record<string, RankedRole> = {
  Shaman: 'Support',
  Priest: 'Healing and shields',
  Knight: 'Healing and shields',
  1004: 'Support',
  1006: 'Support',
  1106: 'Support',
  1218: 'Support',
  1225: 'Support',
  1321: 'Support',
  1406: 'Support',
  1409: 'Healing and shields',
  1415: 'Support',
  1512: 'Support',
  1502: 'Support',
  1503: 'Healing and shields',
  8007: 'Support',
  8009: 'Support'
}

/** The two Trailblazers of a Path are the same: only the first is counted. */
const isTwin = (id: string): boolean => Number(id) > 8000 && Number(id) % 2 === 0

/**
 * Every character by what it brings to a team, from the files of the game alone. Who cannot be measured is left out:
 * the supports and healers whose kit nobody has read yet.
 */
export function rankHsr(files: BenchFiles): Ranked[] {
  const paths = Object.values(files.characters).filter(
    (c) => !isTwin(c.id) && files.character_promotions[c.id]
  )
  const roleOf = (c: (typeof paths)[number]): RankedRole =>
    ROLE_OF[c.id] ?? ROLE_OF[c.path] ?? 'DPS'
  const tested = new Map<string, Tested>()
  for (const c of paths) {
    const bench = withDots(hsrBench(files, c.id))
    const build = equip(bench, (b) => damageOf(bench, b))
    tested.set(c.id, { bench, build, damage: damageOf(bench, build) })
  }
  const best = paths
    .filter((c) => roleOf(c) === 'DPS')
    .sort((x, y) => tested.get(y.id)!.damage - tested.get(x.id)!.damage)
  // who the help is measured on: strong damage dealers of different Paths, or those of Super Break
  const isBreak = (id: string): boolean => Boolean(PLANS[id]?.superBreak)
  const panel: string[] = []
  const inPath = new Map<string, number>()
  for (const c of best) {
    const many = inPath.get(c.path) ?? 0
    if (isBreak(c.id) || c.path === 'Elation' || many >= 2 || panel.length >= 8) continue
    panel.push(c.id)
    inPath.set(c.path, many + 1)
  }
  const breakers = best.filter((c) => isBreak(c.id)).map((c) => c.id)
  const laughing = best.filter((c) => c.path === 'Elation').map((c) => c.id)
  const strong = best.slice(0, 20).map((c) => tested.get(c.id)!.damage)
  const usual = strong[Math.floor(strong.length / 2)] ?? 1

  const out: Ranked[] = []
  for (const c of paths) {
    const role = roleOf(c)
    const { bench, damage } = tested.get(c.id)!
    const kit = HELPS[c.id]
    if (role === 'Support' && !kit) continue
    if (role === 'Healing and shields' && !CARES[c.id]) continue
    const with_ = (
      kit?.superBreak && breakers.length > 0
        ? breakers
        : kit?.elation && laughing.length > 0
          ? laughing
          : panel
    ).filter((id) => id !== c.id)
    const help =
      kit && with_.length > 0
        ? Math.exp(
            with_.reduce((n, id) => n + Math.log(1 + raised(tested.get(id)!, kit)), 0) /
              with_.length
          ) - 1
        : 0
    const care =
      role === 'Healing and shields'
        ? careOf(
            bench,
            equip(bench, (b) => careOf(bench, b))
          )
        : 0
    const own = damage / usual
    const value =
      role === 'DPS'
        ? Math.log(own + help)
        : role === 'Support'
          ? // its own damage is that of who has equipment to help
            Math.log(help + own * 0.3)
          : Math.log(care) + help
    out.push({ id: c.id, role, score: value - agePenalty(c.id), damage, help, care })
  }
  return out.sort((x, y) => y.score - x.score)
}

const UNREAD = 'New: how it is played has not been read by hand yet.'
const known = new Set(Object.values(RELEASED).flatMap((ids) => ids.split(' ')))

export function scoreHsr(texts: string[]): Scored[] {
  const files = Object.fromEntries(
    BENCH_FILES.map((n, i) => [n, JSON.parse(texts[i]) as unknown])
  ) as unknown as BenchFiles
  const names = new Map(parseCharacters(files.characters).map((c) => [c.id, c.name]))
  return rankHsr(files)
    .filter((r) => names.has(r.id))
    .map(({ id, role, score }) => {
      const doubt = DOUBTS[id] ?? (known.has(id) ? undefined : UNREAD)
      return { id, name: names.get(id)!, mode: role, score, ...(doubt && { doubt }) }
    })
}
