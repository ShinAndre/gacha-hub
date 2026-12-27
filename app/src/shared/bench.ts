import type { FgoBench } from './fgo-bench'
import type { GameId } from './types'

/** Raised when the texts are read in another way: the copies kept from an older version are read again. */
export const BENCH_VERSION = 4

/** What changes a stat or a hit. Shares are fractions: 0.12 is 12%. */
export const BENCH_STATS = [
  'atkP',
  'atk',
  'hpP',
  'hp',
  'defP',
  'def',
  'spdP',
  'spd',
  'cr',
  'cd',
  'be',
  'ehr',
  'res',
  'err',
  'heal',
  'dmg',
  'pen',
  'shred',
  'vuln',
  'final',
  'elation',
  /** Merrymake: Elation DMG alone is multiplied by it */
  'merry',
  /** more to the multiplier of a move, all its hits together */
  'multi',
  /** share more of the points Elation DMG takes into account */
  'points'
] as const
export type BenchStat = (typeof BENCH_STATS)[number]

/** Kinds of damage a bonus may be limited to. */
export const BENCH_KINDS = [
  'basic',
  'skill',
  'ult',
  'talent',
  'follow',
  'memo',
  'dot',
  'extra',
  'break',
  'elation'
] as const
export type BenchKind = (typeof BENCH_KINDS)[number]

/** What the stats of the menu come to. */
export const BENCH_TOTALS = [
  'hp',
  'atk',
  'def',
  'spd',
  'cr',
  'cd',
  'be',
  'ehr',
  'res',
  'energy',
  'elation'
] as const
export type BenchTotal = (typeof BENCH_TOTALS)[number]

/** Something always there: a trace, a piece of a set, a Light Cone. */
export interface BenchAdd {
  stat: BenchStat
  value: number
}

/** A sentence of the game that changes the fight, to switch on and off. */
/** A sentence of the game; `{0}` stands for the first of the numbers that change with the level. */
export interface BenchText {
  text: string
  numbers?: string[][]
}
export const sentence = ({ text, numbers }: BenchText, level = 1): string =>
  numbers
    ? text.replace(
        /\{(\d+)\}/g,
        (_, i: string) => numbers[Math.min(level, numbers.length) - 1][Number(i)]
      )
    : text

export interface BenchBonus extends BenchText {
  id: string
  stat: BenchStat
  /** by level or rank, the last one for those beyond */
  values: number[]
  /** the values are shares of this stat of who gives it, as in the menu, up to `max` */
  of?: BenchTotal
  max?: number
  /** the kinds of damage it is for; all of them when missing */
  only?: BenchKind[]
  /** the moves it is for by id, and which of their hits */
  moves?: string[]
  hits?: number[]
  /** how many times it counts against one enemy, two, and so on */
  crowd?: number[]
  /** of CRIT Rate: what goes beyond 100% becomes so much CRIT DMG for each point */
  over?: number
  /** how many times it adds up */
  most: number
  /** how many times it counts until told otherwise: 0 when it goes to somebody else */
  start: number
  /** it counts only from this much of a stat on */
  need?: { stat: BenchTotal; min: number }
  /** it adds up once for every `each` of a stat beyond `from` */
  per?: { stat: BenchTotal; each: number; from: number }
}

export interface BenchHit {
  /** shares of the stat by level */
  values: number[]
  /** what each 100% of Break Effect adds to them */
  perBreak?: number[]
  /** what each 100% of Elation adds to them */
  perElation?: number[]
  of: 'atk' | 'hp' | 'def' | 'break' | 'elation'
  to: 'one' | 'near' | 'all' | 'others' | 'random' | 'split'
  /** by level: how many times it hits */
  times?: number[]
  kind?: 'dot' | 'extra' | 'break' | 'elation'
  /** the level that counts, when it is not that of the move */
  level?: BenchLevel
  /** Elation DMG that always takes so many points into account */
  points?: number
  /** the fewest points it takes into account */
  least?: number
  /** how many times it hits against one enemy, two, and so on */
  crowd?: number[]
  /** the stat is that of the memosprite */
  memo?: true
}

/** What a level is chosen for. */
export const BENCH_LEVELS = ['basic', 'skill', 'ult', 'talent', 'memo', 'elation'] as const
export type BenchLevel = (typeof BENCH_LEVELS)[number]

export interface BenchMove {
  id: string
  name: string
  kind: BenchKind
  /** as the game calls its type */
  type: string
  icon: string
  /** the level that counts, and how many there are */
  level: BenchLevel
  levels: number
  hits: BenchHit[]
  /** uses in a round of the fight, when the game says them */
  uses?: number
}

/** Something with a name and its sentences. */
export interface BenchSource {
  id: string
  name: string
  icon: string
  adds: BenchAdd[]
  bonuses: BenchBonus[]
  /** the sentences on damage and stats that are not counted */
  left: BenchText[]
}

export interface BenchBase {
  hp: number
  atk: number
  def: number
}
/** Stats at level 1 and what each level adds, one for each ascension. */
export type BenchGrowth = { base: BenchBase; step: BenchBase }[]

export interface BenchCone extends Omit<BenchSource, 'adds'> {
  rarity: number
  growth: BenchGrowth
  /** by rank */
  adds: BenchAdd[][]
}

export type BenchPart = Pick<BenchSource, 'adds' | 'bonuses' | 'left'>

export interface BenchSet {
  id: string
  name: string
  icon: string
  /** four pieces, or the two of a planar set */
  planar: boolean
  two: BenchPart
  four?: BenchPart
}

export const BENCH_SLOTS = ['head', 'hands', 'body', 'feet', 'sphere', 'rope'] as const
export type BenchSlot = (typeof BENCH_SLOTS)[number]
export interface BenchMain {
  /** as the game files call it */
  field: string
  /** of an element that is not that of the character it is nothing */
  add?: BenchAdd
  value: number
}

export interface Bench {
  version: typeof BENCH_VERSION
  characterId: string
  element: string
  energy: number
  growth: BenchGrowth
  spd: number
  cr: number
  cd: number
  moves: BenchMove[]
  /** of the memosprite: shares of the Max HP of who called it, and what is added */
  memo?: { hp: number[]; plus: number[] }
  /** of the Path of Elation: Punchline and Certified Banger counted until told otherwise */
  elation?: { punchline: number; banger: number }
  /** the traces that give the level of the skills */
  points: { id: string; level: BenchLevel }[]
  talents: (Omit<BenchSource, 'adds'> & { level: BenchLevel })[]
  traces: BenchSource[]
  eidolons: (BenchSource & { raises: { level: BenchLevel; by: number }[] })[]
  cones: BenchCone[]
  sets: BenchSet[]
  mains: Record<BenchSlot, BenchMain[]>
  /** how much the best roll of a substat gives, and the middle one */
  subs: { field: string; stat: BenchStat; best: number; middle: number }[]
  sources: { label: string; url: string }[]
}

/** The source of what the builds are tested with, asked only for the character that is open. */
export const benchSource = (game: GameId): { id: string; kind: 'bench'; label: string } => ({
  id: `${game}.bench`,
  kind: 'bench',
  label: `${game === 'fgo' ? 'Atlas Academy' : 'StarRailRes'} (build test)`
})
/** Every game has its own way to count. */
export type AnyBench = Bench | FgoBench
export const isFgoBench = (bench: AnyBench): bench is FgoBench => 'deck' in bench
export const hasBench = (game: GameId): boolean => game === 'hsr' || game === 'fgo'
export interface BenchPair {
  a: BenchBuild
  b: BenchBuild
}

/** One build to try, as it is saved. */
export interface BenchBuild {
  level: number
  /** ascensions of the character, by its level when missing */
  ascension?: number
  cone: string
  coneLevel: number
  coneAscension?: number
  rank: number
  eidolon: number
  levels: Record<BenchLevel, number>
  /** traces still locked */
  locked: string[]
  /** the same twice is a set of four */
  sets: string[]
  planar: string
  mains: Record<BenchSlot, string>
  /** of pieces that are not at the last level */
  mainValues: Partial<Record<BenchSlot, number>>
  /** what all the substats add up to */
  subs: Record<string, number>
  /** how many times a bonus counts, for those changed by hand */
  counts: Record<string, number>
  /** uses of each move in a round, for those changed by hand */
  uses: Record<string, number>
  turns: number
  enemies: number
  enemyLevel: number
  weak: boolean
  broken: boolean
  toughness: number
  /** points Elation Skills take into account, and those of the other Elation DMG */
  punchline?: number
  banger?: number
  /** what the team adds */
  team: Partial<Record<BenchStat, number>>
}

export const BENCH_START_LEVELS: Record<BenchLevel, number> = {
  basic: 6,
  skill: 10,
  ult: 10,
  talent: 10,
  memo: 6,
  elation: 10
}

const ascensionAt = (level: number): number => Math.max(0, Math.min(6, Math.ceil(level / 10) - 2))
const grown = (growth: BenchGrowth, level: number, ascension = ascensionAt(level)): BenchBase => {
  const { base, step } = growth[Math.min(ascension, growth.length - 1)]
  const at = (k: keyof BenchBase): number => base[k] + step[k] * (level - 1)
  return { hp: at('hp'), atk: at('atk'), def: at('def') }
}

/** A bonus of a build, where it comes from and the level its value has. */
export interface BenchGiven {
  from: string
  bonus: BenchBonus
  value: number
  level: number
}

/** Every bonus of a build, with the level that counts for its value. */
export function bonusesFor(bench: Bench, b: BenchBuild): BenchGiven[] {
  const out: BenchGiven[] = []
  const add = (from: string, list: BenchBonus[], level: number): void => {
    for (const bonus of list)
      out.push({
        from,
        bonus,
        level,
        value: bonus.values[Math.min(level, bonus.values.length) - 1]
      })
  }
  const levels = levelsFor(bench, b)
  for (const t of bench.talents) add(t.name, t.bonuses, levels[t.level])
  for (const t of bench.traces) if (!b.locked.includes(t.id)) add(t.name, t.bonuses, 1)
  bench.eidolons.slice(0, b.eidolon).forEach((e, i) => add(`E${i + 1} ${e.name}`, e.bonuses, 1))
  const cone = bench.cones.find((c) => c.id === b.cone)
  if (cone) add(cone.name, cone.bonuses, b.rank)
  for (const { name, part } of piecesFor(bench, b)) add(name, part.bonuses, 1)
  return out
}

/** What the texts of a build say that the calculation does not count. */
export function leftOf(bench: Bench, b: BenchBuild): { from: string; text: string }[] {
  const levels = levelsFor(bench, b)
  const cone = bench.cones.find((c) => c.id === b.cone)
  const parts: { from: string; left: BenchText[]; level: number }[] = [
    ...bench.talents.map((t) => ({ from: t.name, left: t.left, level: levels[t.level] })),
    ...bench.traces
      .filter((t) => !b.locked.includes(t.id))
      .map((t) => ({ from: t.name, left: t.left, level: 1 })),
    ...bench.eidolons
      .slice(0, b.eidolon)
      .map((e, i) => ({ from: `E${i + 1} ${e.name}`, left: e.left, level: 1 })),
    ...(cone ? [{ from: cone.name, left: cone.left, level: b.rank }] : []),
    ...piecesFor(bench, b).map(({ name, part }) => ({ from: name, left: part.left, level: 1 }))
  ]
  return parts.flatMap(({ from, left, level }) =>
    left.map((t) => ({ from, text: sentence(t, level) }))
  )
}

/** Levels of the moves, with those the Eidolons add. */
export function levelsFor(bench: Bench, b: BenchBuild): Record<BenchLevel, number> {
  const levels = { ...b.levels }
  for (const e of bench.eidolons.slice(0, b.eidolon))
    for (const { level, by } of e.raises) levels[level] += by
  return levels
}

/** Parts of the relic sets in use. */
export function piecesFor(bench: Bench, b: BenchBuild): { name: string; part: BenchPart }[] {
  const of = (id: string): BenchSet | undefined => bench.sets.find((s) => s.id === id)
  const out: { name: string; part: BenchPart }[] = []
  const [first, second] = b.sets
  for (const id of new Set([first, second, b.planar])) {
    const set = of(id)
    if (set) out.push({ name: set.name, part: set.two })
  }
  const whole = first === second ? of(first) : undefined
  if (whole?.four) out.push({ name: whole.name, part: whole.four })
  return out
}

type Sums = Record<BenchStat, number>
const nothing = (): Sums => Object.fromEntries(BENCH_STATS.map((s) => [s, 0])) as Sums

export type BenchTotals = Record<BenchTotal, number> & { dmg: number; err: number; merry: number }

const BREAK_AT_80 = 3767.5533
const BREAK_OF: Record<string, number> = {
  Physical: 2,
  Fire: 2,
  Ice: 1,
  Thunder: 1,
  Wind: 1.5,
  Quantum: 0.5,
  Imaginary: 0.5
}
/** Elation DMG of level 80; the formula is that of the community, the same in several calculators. */
const ELATION_AT_80 = 7535.107
export const punchlineTimes = (points: number): number => 1 + (5 * points) / (points + 240)
/** The game stops counting Break Effect here where it says so. */
const MOST_BREAK = 3.6

export interface BenchDamage {
  move: BenchMove
  uses: number
  /** to the main enemy, on average and when every hit is critical */
  main: number
  critical: number
  /** to all the enemies, on average */
  all: number
}

export interface BenchResult {
  menu: BenchTotals
  fight: BenchTotals
  moves: BenchDamage[]
  /** of breaking the Weakness once; the game files give it for level 80 only */
  weaknessBreak?: number
  perTurn: number
  perCycle: number
  /** bonuses that count, as many times as they do; 0 when what they need is not there */
  counted: Map<string, number>
}

/** Stats and damage of a build. */
export function calculate(bench: Bench, b: BenchBuild): BenchResult {
  const cone = bench.cones.find((c) => c.id === b.cone)
  const own = grown(bench.growth, b.level, b.ascension)
  const held = cone ? grown(cone.growth, b.coneLevel, b.coneAscension) : { hp: 0, atk: 0, def: 0 }
  const base = { hp: own.hp + held.hp, atk: own.atk + held.atk, def: own.def + held.def }
  const sums = nothing()
  sums.cr = bench.cr
  sums.cd = bench.cd
  const give = (adds: BenchAdd[]): void => {
    for (const { stat, value } of adds) sums[stat] += value
  }
  for (const t of bench.traces) if (!b.locked.includes(t.id)) give(t.adds)
  if (cone) give(cone.adds[Math.min(b.rank, cone.adds.length) - 1])
  for (const { part } of piecesFor(bench, b)) give(part.adds)
  for (const slot of BENCH_SLOTS) {
    const main = bench.mains[slot].find((m) => m.field === b.mains[slot])
    if (main?.add) sums[main.add.stat] += b.mainValues[slot] ?? main.value
  }
  for (const s of bench.subs) sums[s.stat] += b.subs[s.field] ?? 0

  const totals = (s: Sums): BenchTotals => ({
    hp: base.hp * (1 + s.hpP) + s.hp,
    atk: base.atk * (1 + s.atkP) + s.atk,
    def: base.def * (1 + s.defP) + s.def,
    spd: bench.spd * (1 + s.spdP) + s.spd,
    cr: s.cr,
    cd: s.cd,
    be: s.be,
    ehr: s.ehr,
    res: s.res,
    energy: bench.energy,
    elation: s.elation,
    dmg: s.dmg,
    err: 1 + s.err,
    merry: s.merry
  })
  const menu = totals(sums)

  const fight = { ...sums }
  for (const s of BENCH_STATS) fight[s] += b.team[s] ?? 0
  const special: (Pick<BenchBonus, 'stat' | 'moves' | 'hits'> & {
    value: number
    only: BenchKind[]
  })[] = []
  /** CRIT Rate that becomes CRIT DMG beyond 100% */
  const spills: { value: number; over: number }[] = []
  const counted = new Map<string, number>()
  const all = bonusesFor(bench, b)
  const later = ({ bonus }: (typeof all)[number]): boolean =>
    Boolean(bonus.need || bonus.per || bonus.of)
  const apply = ({ bonus, value }: (typeof all)[number], now: BenchTotals): void => {
    let times = b.counts[bonus.id] ?? bonus.start
    if (bonus.crowd) times *= at(bonus.crowd, b.enemies)
    if (bonus.need && now[bonus.need.stat] < bonus.need.min - 1e-9) times = 0
    if (bonus.per)
      times = Math.min(
        times,
        Math.max(0, Math.floor((now[bonus.per.stat] - bonus.per.from) / bonus.per.each + 1e-9))
      )
    counted.set(bonus.id, times)
    const each = bonus.of ? Math.min(value * now[bonus.of], bonus.max ?? Infinity) : value
    if (!times) return
    if (bonus.over) spills.push({ value: each * times, over: bonus.over })
    if (bonus.only || bonus.moves || bonus.stat === 'final')
      special.push({
        stat: bonus.stat,
        value: each * times,
        only: bonus.only ?? [],
        moves: bonus.moves,
        hits: bonus.hits
      })
    else fight[bonus.stat] += each * times
  }
  for (const x of all) if (!later(x)) apply(x, menu)
  // what depends on a stat looks at it with everything else in place, and on Elation after what gives Elation
  const onElation = ({ bonus }: (typeof all)[number]): boolean =>
    [bonus.need?.stat, bonus.per?.stat, bonus.of].includes('elation')
  for (const last of [false, true]) {
    const now = totals(fight)
    for (const x of all) if (later(x) && onElation(x) === last) apply(x, now)
    for (const { value, over } of last ? [] : spills) {
      const beyond = Math.min(value, Math.max(0, fight.cr - 1))
      fight.cr -= beyond
      fight.cd += beyond * over
    }
  }
  const end = totals(fight)

  const levels = levelsFor(bench, b)
  const def = (shred: number): number => 100 / ((b.enemyLevel + 20) * Math.max(0, 1 - shred) + 100)
  const toughness = b.broken ? 1 : 0.9
  const breaking =
    b.level === 80
      ? BREAK_AT_80 * (BREAK_OF[bench.element] ?? 1) * (0.5 + b.toughness / 40)
      : undefined
  const hurt = (
    kinds: BenchKind[],
    amount: (be: number, sum: (stat: BenchStat) => number) => number,
    crits: boolean,
    plain: boolean,
    move = '',
    index = 0
  ): { average: number; critical: number } => {
    // the damage over time of a move may stand apart from it, under its id and `.dot`
    const id = move.split('.')[0]
    const mine = special.filter(
      (x) =>
        (!x.only.length || x.only.some((k) => kinds.includes(k))) &&
        (!x.moves || x.moves.includes(id)) &&
        (!x.hits || x.hits.includes(index))
    )
    const sum = (stat: BenchStat): number =>
      mine
        .filter((x) => x.stat === stat)
        .reduce((n, x) => n + x.value, stat === 'dmg' && !plain ? 0 : fight[stat])
    const final = mine.filter((x) => x.stat === 'final').reduce((n, x) => n * (1 + x.value), 1)
    const resisted = Math.min(2, Math.max(0.1, 1 - (b.weak ? 0 : 0.2) + sum('pen')))
    const flat =
      amount(end.be, sum) *
      (1 + sum('dmg')) *
      def(sum('shred')) *
      resisted *
      (1 + sum('vuln')) *
      toughness *
      final
    const cd = sum('cd')
    return crits
      ? {
          average: flat * (1 + Math.min(1, Math.max(0, sum('cr'))) * cd),
          critical: flat * (1 + cd)
        }
      : { average: flat, critical: flat }
  }
  const stat = (hit: BenchHit): number =>
    hit.of === 'break' || hit.of === 'elation'
      ? 0
      : hit.memo && hit.of === 'hp' && bench.memo
        ? end.hp * at(bench.memo.hp, levels.talent) + at(bench.memo.plus, levels.talent)
        : end[hit.of]
  const n = b.enemies
  const moves = bench.moves.map((move): BenchDamage => {
    const out = { move, uses: b.uses[move.id] ?? 0, main: 0, critical: 0, all: 0 }
    move.hits.forEach((hit, index) => {
      const level = levels[hit.level ?? move.level]
      const broken = hit.kind === 'break'
      const laughs = hit.of === 'elation'
      if ((broken || laughs) && breaking === undefined) return
      const share =
        at(hit.values, level) * (hit.crowd ? at(hit.crowd, n) : at(hit.times ?? [1], level))
      const more = hit.perBreak ? at(hit.perBreak, level) : 0
      const joy = hit.perElation ? at(hit.perElation, level) * end.elation : 0
      const held =
        hit.points ??
        (move.level === 'elation'
          ? (b.punchline ?? bench.elation?.punchline ?? 0)
          : (b.banger ?? bench.elation?.banger ?? 0))
      const { average, critical } = hurt(
        hit.kind ? [hit.kind] : [move.kind],
        (be, sum) => {
          const all = share + sum('multi')
          const points = Math.max(hit.least ?? 0, held * (1 + sum('points')))
          return broken
            ? all * breaking! * (1 + be)
            : laughs
              ? all *
                ELATION_AT_80 *
                (1 + end.elation) *
                (1 + sum('merry')) *
                punchlineTimes(points)
              : (all + joy + more * Math.min(be, MOST_BREAK)) * stat(hit)
        },
        !hit.kind || hit.kind === 'extra' || laughs,
        !broken && !laughs,
        move.id,
        index
      )
      // how much of it the main enemy takes, and how many times it is dealt in all
      const [main, all] = {
        one: [1, 1],
        near: [0, Math.min(2, n - 1)],
        all: [1, n],
        others: [0, n - 1],
        random: [1 / n, 1],
        split: [1 / n, 1]
      }[hit.to]
      out.main += average * main
      out.critical += critical * main
      out.all += average * all
    })
    return out
  })
  const perTurn = moves.reduce((sum, m) => sum + m.uses * m.all, 0) / Math.max(1, b.turns)
  return {
    menu,
    fight: end,
    moves,
    ...(breaking !== undefined && {
      weaknessBreak: hurt(['break'], (be) => breaking * (1 + be), false, false).average
    }),
    perTurn,
    perCycle: (perTurn * end.spd) / 100,
    counted
  }
}
/** Super Break DMG to a broken enemy for this much Toughness reduced, on the scale where a Basic ATK reduces 10. */
export const superBreakOf = (
  bench: Bench,
  b: BenchBuild,
  r: BenchResult,
  toughness: number
): number =>
  // the same as breaking the Weakness, with the Toughness in place of the element and of the size of the bar
  (((r.weaknessBreak ?? 0) / (BREAK_OF[bench.element] ?? 1) / (0.5 + b.toughness / 40)) *
    (toughness / 10)) /
  (b.broken ? 1 : 0.9)

const at = (values: number[], level: number): number =>
  values[Math.max(0, Math.min(level, values.length) - 1)]

/** What one more roll of each substat gives, the best first. */
export function rollsWorth(bench: Bench, b: BenchBuild): { field: string; gain: number }[] {
  const now = calculate(bench, b).perCycle
  if (!now) return []
  return bench.subs
    .map(({ field, middle }) => ({
      field,
      gain:
        calculate(bench, { ...b, subs: { ...b.subs, [field]: (b.subs[field] ?? 0) + middle } })
          .perCycle /
          now -
        1
    }))
    .sort((x, y) => y.gain - x.gain)
}
