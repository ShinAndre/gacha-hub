/** Raised when the data are read in another way: the copies kept from an older version are read again. */
export const FGO_BENCH_VERSION = 2

export const FGO_CARDS = ['buster', 'arts', 'quick', 'extra'] as const
export type FgoCard = (typeof FGO_CARDS)[number]

/** What changes a hit. Shares are fractions, `flat` is damage, `charge` is a share of the NP gauge. */
export const FGO_STATS = [
  'atk',
  'card',
  'cardAtk',
  'power',
  'np',
  'crit',
  'special',
  'flat',
  'gain',
  'def',
  'charge'
] as const
export type FgoStat = (typeof FGO_STATS)[number]

export interface FgoEffect {
  id: string
  stat: FgoStat
  /** by level, then by Overcharge; the last one for those beyond */
  values: number[][]
  /** the cards it is for; all of them when missing */
  cards?: FgoCard[]
  /** only for the Noble Phantasm, or never for it */
  part?: 'np' | 'face'
  /** traits of the enemy, one of which is needed, or all of them */
  vs?: { traits: string[]; all?: boolean }
  /** what must be true besides, in words: it starts switched off */
  when?: string
  /** below 1 when it may not work */
  chance?: number
  /** one of the options of the skill */
  pick?: number
  /** of a Noble Phantasm: comes before its damage */
  before?: boolean
  /** how long it lasts; missing for what is always there */
  turns?: number
}

/** A skill, a passive, a Craft Essence: its sentence and what is counted of it. */
export interface FgoSource {
  id: string
  name: string
  text: string
  effects: FgoEffect[]
  /** effects that may touch the damage and are not counted */
  left: string[]
}
export interface FgoNp extends FgoSource {
  card: FgoCard
  /** the versions of one Noble Phantasm, from the first */
  version: number
  /** NP gained by each hit, by NP level, and the hits */
  gain: number[]
  hits: number[]
  /** missing for those that deal no damage */
  damage?: {
    all: boolean
    /** by NP level, then by Overcharge */
    values: number[][]
    /** more damage against these traits: a multiplier by Overcharge */
    extra?: { traits: string[]; all?: boolean; values: number[] }
    /** more damage for each of something, up to a limit */
    each?: { name: string; base: number; by: number; most: number }
    /** added in full when no HP is left */
    lowHp?: number[][]
  }
}
export interface FgoCe {
  id: string
  name: string
  icon: string
  rarity: number
  levels: number
  /** which of the growths of the bench */
  atk: number
  hp: number
  /** as it is, and limit broken to the maximum */
  normal: FgoSource
  max: FgoSource
}
export interface FgoRules {
  /** by card and position: its damage and its NP */
  cards: Record<FgoCard, { atk: number[]; np: number[] }>
  /** what a first Buster and a first Arts give to all the cards of the turn */
  firstBuster: number
  firstArts: number
  rate: number
  crit: number
  critNp: number
  busterChain: number
  artsChain: number
  extraSame: number
  extra: number
  low: number
  high: number
}
export interface FgoBench {
  version: number
  characterId: string
  className: string
  attribute: string
  rarity: number
  lvMax: number
  atk: number[]
  hp: number[]
  deck: FgoCard[]
  hits: Record<FgoCard, number[]>
  /** NP gained by each hit of a card, by NP level */
  gain: Record<FgoCard, number[]>
  classRate: number
  /** multipliers against each class and attribute */
  classes: Record<string, number>
  attributes: Record<string, number>
  rules: FgoRules
  /** each skill in its versions, from the first */
  skills: (FgoSource & { slot: number })[][]
  passives: FgoSource[]
  appends: (FgoSource & { slot: number })[]
  nps: FgoNp[]
  ces: FgoCe[]
  /** ATK or HP by level, shared by the Craft Essences that grow alike */
  growths: number[][]
  sources: { label: string; url: string }[]
}

export const FGO_TURN = ['np', 'buster', 'arts', 'quick', 'other'] as const
export type FgoPlay = (typeof FGO_TURN)[number]
export const FGO_TEAM = [
  'atk',
  'buster',
  'arts',
  'quick',
  'np',
  'crit',
  'power',
  'gain',
  'def',
  'charge'
] as const
export type FgoTeam = (typeof FGO_TEAM)[number]

export interface FgoBuild {
  level: number
  fouAtk: number
  fouHp: number
  ce: string
  ceLevel: number
  ceMax: boolean
  np: string
  npLevel: number
  overcharge: number
  /** by slot; 0 is not used in this turn */
  skills: number[]
  /** version of each skill */
  versions: number[]
  /** option chosen for each skill that has some */
  picks: number[]
  /** by slot; 0 is locked */
  appends: number[]
  /** effects switched by hand */
  on: Record<string, boolean>
  turn: FgoPlay[]
  critChance: number
  enemyClass: string
  enemyAttribute: string
  enemyTraits: string[]
  enemies: number
  /** what the Noble Phantasm counts, if it does */
  count: number
  /** share of the own HP left */
  hpLeft: number
  team: Partial<Record<FgoTeam, number>>
}
export interface FgoPair {
  a: FgoBuild
  b: FgoBuild
}

const at = <T>(list: T[], i: number): T => list[Math.max(0, Math.min(i, list.length - 1))]
export const npOf = (bench: FgoBench, b: FgoBuild): FgoNp | undefined =>
  bench.nps.find((n) => n.id === b.np) ?? bench.nps.at(-1)
export const ceOf = (bench: FgoBench, b: FgoBuild): FgoCe | undefined =>
  bench.ces.find((c) => c.id === b.ce)

/** An effect of the build, with its value at the levels chosen. */
export interface FgoGiven {
  from: FgoSource
  kind: 'skill' | 'passive' | 'append' | 'ce' | 'np'
  effect: FgoEffect
  value: number
  on: boolean
}

export function sourcesOf(
  bench: FgoBench,
  b: FgoBuild
): { from: FgoSource; kind: FgoGiven['kind']; level: number; pick?: number }[] {
  const ce = ceOf(bench, b)
  const np = npOf(bench, b)
  return [
    ...bench.skills.flatMap((versions, i) =>
      b.skills[i] > 0
        ? [
            {
              from: at(versions, b.versions[i] ?? versions.length),
              kind: 'skill' as const,
              level: b.skills[i],
              pick: b.picks[i] ?? 0
            }
          ]
        : []
    ),
    ...(np && b.turn.includes('np') ? [{ from: np, kind: 'np' as const, level: b.npLevel }] : []),
    ...(ce ? [{ from: b.ceMax ? ce.max : ce.normal, kind: 'ce' as const, level: 1 }] : []),
    ...bench.appends.flatMap((from, i) =>
      b.appends[i] > 0 ? [{ from, kind: 'append' as const, level: b.appends[i] }] : []
    ),
    ...bench.passives.map((from) => ({ from, kind: 'passive' as const, level: 1 }))
  ]
}

export const effectsOf = (bench: FgoBench, b: FgoBuild): FgoGiven[] =>
  sourcesOf(bench, b).flatMap(({ from, kind, level, pick }) =>
    from.effects
      .filter((e) => e.pick === undefined || e.pick === pick)
      .map((effect) => ({
        from,
        kind,
        effect,
        value: at(at(effect.values, level - 1), b.overcharge - 1),
        on: b.on[effect.id] ?? !effect.when
      }))
  )

const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)
/** The class and the attribute of the enemy are traits too. */
export const fromKind = (trait: string): boolean => /^(class|attribute)[A-Z]/.test(trait)
export function meets(b: FgoBuild, traits: string[], all = false): boolean {
  const has = new Set([
    `class${capital(b.enemyClass)}`,
    `attribute${capital(b.enemyAttribute)}`,
    ...b.enemyTraits
  ])
  return all ? traits.every((t) => has.has(t)) : traits.some((t) => has.has(t))
}

/** Traits of the enemy that change something in this build, to be ticked. */
export function traitsFor(bench: FgoBench, b: FgoBuild): string[] {
  const extra = b.turn.includes('np') ? npOf(bench, b)?.damage?.extra?.traits : undefined
  return [
    ...new Set([...effectsOf(bench, b).flatMap((g) => g.effect.vs?.traits ?? []), ...(extra ?? [])])
  ]
    .filter((t) => !fromKind(t))
    .sort()
}

/** The most each kind of bonus can add up to in the game. */
const CAPS: Partial<Record<FgoStat, number>> = {
  atk: 4,
  card: 4,
  cardAtk: 4,
  power: 10,
  np: 5,
  crit: 5,
  gain: 4
}
/** The gauge holds 100% for each part the level of the Noble Phantasm opens. */
export const gaugeTop = (npLevel: number): number => (npLevel >= 5 ? 3 : npLevel >= 2 ? 2 : 1)

export interface FgoHit {
  key: string
  play: 'np' | FgoCard
  card: FgoCard
  low: number
  average: number
  critical: number
  /** share of the NP gauge gained */
  gain: number
}
export interface FgoResult {
  atk: number
  hp: number
  hits: FgoHit[]
  /** average damage of the turn to the main enemy */
  total: number
  /** the same, critical hits only */
  best: number
  /** to all the enemies */
  all: number
  gaugeBefore: number
  gaugeAfter: number
  /** bonuses added up, as they are on the last card */
  sums: Record<Exclude<FgoStat, 'card' | 'cardAtk' | 'charge'>, number> & {
    buster: number
    arts: number
    quick: number
  }
}

export function calculateFgo(bench: FgoBench, b: FgoBuild): FgoResult {
  const { rules } = bench
  const ce = ceOf(bench, b)
  const np = npOf(bench, b)
  const atk =
    at(bench.atk, b.level - 1) + b.fouAtk + (ce ? at(bench.growths[ce.atk], b.ceLevel - 1) : 0)
  const hp =
    at(bench.hp, b.level - 1) + b.fouHp + (ce ? at(bench.growths[ce.hp], b.ceLevel - 1) : 0)
  const given = effectsOf(bench, b).filter(
    (g) => g.on && (!g.effect.vs || meets(b, g.effect.vs.traits, g.effect.vs.all))
  )
  const usesNp = b.turn.indexOf('np')
  /** What a stat adds up to for one card; the effects of the Noble Phantasm only once it was used. */
  const sum = (stat: FgoStat, card: FgoCard | null, isNp: boolean, index: number): number => {
    let total = 0
    for (const { effect: e, kind, value } of given) {
      if (e.stat !== stat) continue
      if (e.cards && !(card && e.cards.includes(card))) continue
      if (e.part && e.part !== (isNp ? 'np' : 'face')) continue
      if (kind === 'np' && (index < usesNp || (index === usesNp && !e.before))) continue
      total += value
    }
    const team = b.team
    if (stat === 'card') total += (card && card !== 'extra' && team[card]) || 0
    else if (stat !== 'cardAtk' && stat !== 'special' && stat !== 'flat') total += team[stat] ?? 0
    return Math.min(total, CAPS[stat] ?? Infinity)
  }

  const plays = b.turn
  const colours = plays.map((p) => (p === 'np' ? np?.card : p === 'other' ? undefined : p))
  const own = plays.length === 3 && !plays.includes('other')
  const same = own && colours.every((c) => c === colours[0]) ? colours[0] : undefined
  // three different ones give the bonuses of all of them, whichever comes first
  const mixed = own && new Set(colours).size === 3
  const first = (card: FgoCard): boolean => colours[0] === card || mixed
  const facing =
    bench.classRate * (bench.classes[b.enemyClass] ?? 1) * (bench.attributes[b.enemyAttribute] ?? 1)

  const hit = (play: 'np' | FgoCard, card: FgoCard, index: number): FgoHit => {
    const isNp = play === 'np'
    const isExtra = play === 'extra'
    const place = isNp || isExtra ? 0 : index
    const s = (stat: FgoStat): number => sum(stat, card, isNp, index)
    const cardUp = Math.min(s('card'), 4)
    const damage = isNp ? np?.damage : undefined
    let much = 1
    if (isNp) {
      const oc = b.overcharge - 1
      much = damage ? at(at(damage.values, b.npLevel - 1), oc) : 0
      if (damage?.lowHp) much += at(at(damage.lowHp, b.npLevel - 1), oc) * (1 - b.hpLeft)
    }
    const extra = damage?.extra
    const more = extra && meets(b, extra.traits, extra.all) ? at(extra.values, b.overcharge - 1) : 1
    const each = damage?.each
    const times = each && b.count > 0 ? each.base + each.by * Math.min(b.count, each.most) : 1
    const start = isNp || !first('buster') ? 0 : rules.firstBuster
    const base =
      atk *
      much *
      (start + at(rules.cards[card].atk, place) * Math.max(0, 1 + cardUp + s('cardAtk'))) *
      facing *
      rules.rate *
      Math.max(0, 1 + s('atk') + s('def')) *
      (isExtra ? (same ? rules.extraSame : rules.extra) : 1) *
      (1 + s('special')) *
      more *
      times
    const power = 1 + s('power') + (isNp ? s('np') : 0)
    const chain = !isNp && card === 'buster' && same === 'buster' ? atk * rules.busterChain : 0
    const dealt = much > 0 ? s('flat') + chain : 0
    const plain = base * Math.max(0.001, power) + dealt
    const canCrit = !isNp && !isExtra
    const critical = canCrit
      ? base * rules.crit * Math.max(0.001, power + s('crit')) + dealt
      : plain
    const chance = canCrit ? b.critChance : 0
    const hits = isNp ? (np?.damage ? np.hits : []) : bench.hits[card]
    const each1 = isNp ? at(np?.gain ?? [0], b.npLevel - 1) : at(bench.gain[card], b.npLevel - 1)
    const startNp = isNp || !first('arts') ? 0 : rules.firstArts
    const perHit = (crit: number): number =>
      Math.floor(
        each1 *
          (startNp + at(rules.cards[card].np, place) * Math.max(0, 1 + cardUp)) *
          (1 + s('gain')) *
          crit +
          1e-6
      )
    const targets = isNp && np?.damage?.all ? b.enemies : 1
    return {
      key: `${index}`,
      play,
      card,
      low: base * rules.low * Math.max(0.001, power) + dealt,
      average: plain + (critical - plain) * chance,
      critical,
      gain:
        ((perHit(1) + (perHit(rules.critNp) - perHit(1)) * chance) * hits.length * targets) / 10_000
    }
  }

  const hits: FgoHit[] = []
  const top = gaugeTop(b.npLevel)
  const charge = (kinds: (k: FgoGiven['kind']) => boolean): number =>
    given
      .filter((g) => g.effect.stat === 'charge' && kinds(g.kind))
      .reduce((n, g) => n + g.value, 0)
  const before = Math.min(top, Math.max(0, charge((k) => k !== 'np') + (b.team.charge ?? 0)))
  let gauge = before
  if (same === 'arts') gauge += rules.artsChain
  plays.forEach((p, i) => {
    if (p === 'other') return
    if (p === 'np' && !np) return
    const h = p === 'np' ? hit('np', np!.card, i) : hit(p, p, i)
    hits.push(h)
    if (p === 'np') gauge = (same === 'arts' ? rules.artsChain : 0) + charge((k) => k === 'np')
    gauge += h.gain
  })
  if (own) {
    hits.push(hit('extra', 'extra', 3))
    gauge += hits.at(-1)!.gain
  }
  const total = hits.reduce((n, h) => n + h.average, 0)
  const wide = np?.damage?.all ? (hits.find((h) => h.play === 'np')?.average ?? 0) : 0
  const last = (stat: FgoStat, card: FgoCard | null = null): number =>
    sum(stat, card, stat === 'np', 9)
  return {
    atk,
    hp,
    hits,
    total,
    best: hits.reduce((n, h) => n + h.critical, 0),
    all: total + wide * (b.enemies - 1),
    gaugeBefore: before,
    gaugeAfter: Math.min(top, Math.max(0, gauge)),
    sums: {
      atk: last('atk'),
      buster: last('card', 'buster'),
      arts: last('card', 'arts'),
      quick: last('card', 'quick'),
      np: last('np'),
      crit: last('crit'),
      power: last('power'),
      special: last('special'),
      flat: last('flat'),
      gain: last('gain'),
      def: last('def')
    }
  }
}

/** What ten points more of each bonus would add to the damage, the most useful first. */
export function pointsWorth(bench: FgoBench, b: FgoBuild): { team: FgoTeam; gain: number }[] {
  const now = calculateFgo(bench, b).total
  if (!now) return []
  return FGO_TEAM.filter((t) => t !== 'gain' && t !== 'charge' && t !== 'def')
    .map((team) => {
      const more = { ...b.team, [team]: (b.team[team] ?? 0) + 0.1 }
      return { team, gain: calculateFgo(bench, { ...b, team: more }).total / now - 1 }
    })
    .sort((x, y) => y.gain - x.gain)
}

/** Classes an enemy can be tested as. */
export const ENEMY_CLASSES = [
  'saber',
  'archer',
  'lancer',
  'rider',
  'caster',
  'assassin',
  'berserker',
  'shielder',
  'ruler',
  'avenger',
  'alterEgo',
  'moonCancer',
  'foreigner',
  'pretender'
]

/** A build to begin with: everything at its top, and no Craft Essence. */
export function startFgo(bench: FgoBench): FgoBuild {
  const np = bench.nps.at(-1)
  const weak = ENEMY_CLASSES.filter((c) => (bench.classes[c] ?? 1) > 1)
  // the cards of the colour of the Noble Phantasm, then the strongest ones
  const rank = (c: FgoCard): number => (c === np?.card ? 0 : c === 'buster' ? 1 : 2)
  const deck = bench.deck.filter((c) => c !== 'extra').sort((x, y) => rank(x) - rank(y))
  return {
    level: bench.lvMax,
    fouAtk: 1000,
    fouHp: 1000,
    ce: '',
    ceLevel: 1,
    ceMax: false,
    np: np?.id ?? '',
    npLevel: bench.rarity < 4 ? 5 : 1,
    overcharge: 1,
    skills: bench.skills.map(() => 10),
    versions: bench.skills.map((v) => v.length - 1),
    picks: bench.skills.map(() => 0),
    appends: bench.appends.map(() => 0),
    on: {},
    turn: np ? ['np', deck[0] as FgoPlay, deck[1] as FgoPlay] : (deck.slice(0, 3) as FgoPlay[]),
    critChance: 0.5,
    enemyClass: weak.find((c) => c !== 'berserker') ?? weak[0] ?? 'saber',
    enemyAttribute: ENEMY_ATTRIBUTES.includes(bench.attribute) ? bench.attribute : 'human',
    enemyTraits: [],
    enemies: 3,
    count: 0,
    hpLeft: 1,
    team: {}
  }
}
export const ENEMY_ATTRIBUTES = ['human', 'sky', 'earth', 'star', 'beast']
