import {
  BENCH_SLOTS,
  BENCH_START_LEVELS,
  calculate,
  type Bench,
  type BenchBuild,
  type BenchSlot
} from './bench'
import type { Build, ShowcaseCharacter, Stat } from './types'

const plain = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]/g, '')
const holds = (text: string, name: string): boolean => plain(text).includes(plain(name))

/** How the pages of builds write the stats, by their name in the files of the game. */
const WRITTEN: [RegExp, string][] = [
  [/crit(?:ical)? ?rate/i, 'CriticalChanceBase'],
  [/crit(?:ical)? ?(?:dmg|damage)/i, 'CriticalDamageBase'],
  [/break/i, 'BreakDamageAddedRatioBase'],
  [/hit rate|ehr/i, 'StatusProbabilityBase'],
  [/effect res/i, 'StatusResistanceBase'],
  [/heal/i, 'HealRatioBase'],
  [/energy|err/i, 'SPRatioBase'],
  [/spd|speed/i, 'SpeedDelta'],
  [/atk|attack/i, 'AttackAddedRatio'],
  [/def/i, 'DefenceAddedRatio'],
  [/hp/i, 'HPAddedRatio'],
  [/dmg|damage/i, '']
]
const fieldOf = (text: string, element: string): string | undefined => {
  const found = WRITTEN.find(([r]) => r.test(text))
  return found && (found[1] || `${element}AddedRatio`)
}

const SLOT_WORDS: Record<BenchSlot, RegExp> = {
  head: /head/i,
  hands: /hand/i,
  body: /body/i,
  feet: /feet|boots/i,
  sphere: /sphere/i,
  rope: /rope/i
}
/** Substats of a finished set of relics that go where they are useful, for those who have no account to start from. */
const ROLLS = 24

/** The strongest Basic ATK or Skill at every turn, one Ultimate, and what follows once. */
function usesOf(bench: Bench, b: BenchBuild): Record<string, number> {
  const { moves } = calculate(bench, b)
  const uses: Record<string, number> = {}
  const strongest = (kinds: string[]): string | undefined =>
    moves
      .filter((m) => kinds.includes(m.move.kind) && m.move.uses === undefined)
      .sort((x, y) => y.all - x.all)[0]?.move.id
  const set = (id: string | undefined, n: number): void => {
    if (id) uses[id] = n
  }
  set(strongest(['basic', 'skill']), b.turns)
  set(strongest(['memo']), b.turns)
  set(strongest(['ult']), 1)
  set(strongest(['elation']), b.turns)
  for (const { move } of moves)
    if (move.uses !== undefined) uses[move.id] = move.uses
    else if (move.kind === 'follow' || move.kind === 'talent') uses[move.id] = 1
  return uses
}

/** A build to begin with: that of the page of recommended builds, or the first of the lists. */
export function startBuild(bench: Bench, recommended?: Build | null): BenchBuild {
  const first = <T extends { name: string }>(names: string[] = [], list: T[]): T[] => [
    ...new Set(names.flatMap((n) => list.filter((x) => holds(n, x.name))))
  ]
  const cone = first(recommended?.weapons, bench.cones)[0] ?? bench.cones[0]
  const cavern = bench.sets.filter((s) => !s.planar)
  const planars = bench.sets.filter((s) => s.planar)
  const set = first(recommended?.sets.slice(0, 1), cavern)
  const sets =
    set.length > 1
      ? [set[0].id, set[1].id]
      : [set[0] ?? cavern[0], set[0] ?? cavern[0]].map((s) => s?.id ?? '')
  const scales = bench.moves[0]?.hits[0]?.of
  const main = {
    atk: 'AttackAddedRatio',
    hp: 'HPAddedRatio',
    def: 'DefenceAddedRatio',
    break: '',
    elation: 'AttackAddedRatio'
  }[scales ?? 'atk']
  const usual: Record<BenchSlot, string> = {
    head: 'HPDelta',
    hands: 'AttackDelta',
    body: 'CriticalDamageBase',
    feet: main,
    sphere: `${bench.element}AddedRatio`,
    rope: main
  }
  const mains = Object.fromEntries(
    BENCH_SLOTS.map((slot) => {
      const said = Object.entries(recommended?.mainStats ?? {}).find(([k]) =>
        SLOT_WORDS[slot].test(k)
      )?.[1]
      const wanted = [
        ...(said ?? '').split(/\/|,| or |\n|>/).map((t) => t && fieldOf(t, bench.element)),
        usual[slot]
      ]
      const known = bench.mains[slot]
      return [slot, wanted.find((f) => f && known.some((m) => m.field === f)) || known[0].field]
    })
  ) as Record<BenchSlot, string>
  const useful = [
    ...new Set(
      (recommended?.subStats ?? [])
        .flatMap((s) => s.split(/\/|,|>/))
        .flatMap((s) => fieldOf(s, bench.element) ?? [])
    )
  ].flatMap((f) => bench.subs.find((s) => s.field === f) ?? [])
  const rolled = (
    useful.length > 0
      ? useful
      : ['CriticalChanceBase', 'CriticalDamageBase', main, 'SpeedDelta'].flatMap(
          (f) => bench.subs.find((s) => s.field === f) ?? []
        )
  ).slice(0, 4)
  const b: BenchBuild = {
    level: 80,
    cone: cone?.id ?? '',
    coneLevel: 80,
    rank: cone && cone.rarity < 5 ? 5 : 1,
    eidolon: 0,
    levels: { ...BENCH_START_LEVELS },
    locked: [],
    sets,
    planar: (first(recommended?.planars, planars)[0] ?? planars[0])?.id ?? '',
    mains,
    mainValues: {},
    subs: Object.fromEntries(rolled.map((s) => [s.field, (s.middle * ROLLS) / rolled.length])),
    counts: {},
    uses: {},
    turns: 3,
    enemies: 1,
    enemyLevel: 90,
    weak: true,
    broken: false,
    toughness: 90,
    team: {}
  }
  return { ...b, uses: usesOf(bench, b) }
}

const numberOf = (s: Stat): number => {
  if (s.value !== undefined) return s.value
  const n = Number.parseFloat(s.display.replace(/,/g, '')) || 0
  return s.display.includes('%') ? n / 100 : n
}

/** How the account names a stat, as a number and as a share, by its name in the files of the game. */
const IN_ACCOUNT: Record<string, [string, string]> = {
  hp: ['HPDelta', 'HPAddedRatio'],
  atk: ['AttackDelta', 'AttackAddedRatio'],
  def: ['DefenceDelta', 'DefenceAddedRatio'],
  spd: ['SpeedDelta', 'SpeedAddedRatio'],
  crit_rate: ['', 'CriticalChanceBase'],
  crit_dmg: ['', 'CriticalDamageBase'],
  break_dmg: ['', 'BreakDamageAddedRatioBase'],
  effect_hit: ['', 'StatusProbabilityBase'],
  effect_res: ['', 'StatusResistanceBase'],
  sp_rate: ['', 'SPRatioBase'],
  heal_rate: ['', 'HealRatioBase']
}
const nameOf = ({ field, display }: Stat): string =>
  IN_ACCOUNT[field]?.[display.includes('%') ? 1 : 0] ??
  // lightning_dmg is thunder_dmg there too
  field.replace(/^(\w)(\w*)_dmg$/, (_, a: string, b: string) => `${a.toUpperCase()}${b}AddedRatio`)

/** The build a character has in the account now. */
export function accountBuild(bench: Bench, mine: ShowcaseCharacter): BenchBuild {
  const b = startBuild(bench)
  const { lightCone, traces } = mine
  const cone = lightCone && bench.cones.find((c) => plain(c.name) === plain(lightCone.name))
  const worn = mine.sets.flatMap(({ name, num }) => {
    const set = bench.sets.find((s) => plain(s.name) === plain(name))
    return set ? [{ set, num }] : []
  })
  const cavern = worn.filter((w) => !w.set.planar && w.num >= 2).sort((x, y) => y.num - x.num)
  const sets =
    (cavern[0]?.num ?? 0) >= 4
      ? [cavern[0].set.id, cavern[0].set.id]
      : [cavern[0]?.set.id ?? '', cavern[1]?.set.id ?? '']
  // the relics come in the order of the slots, but one may be missing: each goes where its main stat can be
  const mains = { ...b.mains }
  const mainValues: BenchBuild['mainValues'] = Object.fromEntries(BENCH_SLOTS.map((s) => [s, 0]))
  let from = 0
  mine.relics.forEach((r) => {
    const field = nameOf(r.main)
    const at = BENCH_SLOTS.findIndex(
      (s, i) => i >= from && bench.mains[s].some((m) => m.field === field)
    )
    if (at < 0) return
    const slot = BENCH_SLOTS[at]
    mains[slot] = field
    mainValues[slot] = numberOf(r.main)
    from = at + 1
  })
  const subs: Record<string, number> = {}
  for (const s of mine.relics.flatMap((r) => r.subs))
    subs[nameOf(s)] = (subs[nameOf(s)] ?? 0) + numberOf(s)
  // a kit with a later version has ids with one more 1 in front
  const levelOf = (id: string): number | undefined => traces?.[id] ?? traces?.[id.slice(1)]
  const levels = { ...b.levels }
  for (const { id, level } of [...bench.points].reverse())
    levels[level] = Math.max(1, levelOf(id) ?? levels[level])
  const build: BenchBuild = {
    ...b,
    level: mine.level || 80,
    ...(mine.ascension !== undefined && { ascension: mine.ascension }),
    cone: cone ? cone.id : '',
    coneLevel: lightCone?.level || 80,
    ...(lightCone?.ascension !== undefined && { coneAscension: lightCone.ascension }),
    rank: lightCone?.rank || 1,
    eidolon: Math.min(6, mine.rank),
    levels,
    locked: traces ? bench.traces.filter((t) => !levelOf(t.id)).map((t) => t.id) : [],
    sets,
    planar: worn.find((w) => w.set.planar && w.num >= 2)?.set.id ?? '',
    mains,
    mainValues,
    subs
  }
  return { ...build, uses: usesOf(bench, build) }
}
