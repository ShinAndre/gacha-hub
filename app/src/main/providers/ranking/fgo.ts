import {
  calculateFgo,
  effectsOf,
  startFgo,
  traitsFor,
  npOf,
  type FgoBench,
  type FgoBuild,
  type FgoCard
} from '../../../shared/fgo-bench'
import { fgoBench, type FgoFiles, type FgoServant } from '../bench/fgo'
import { servantNames, type Servant } from '../fgo/data'
import type { Scored } from './calculated'
import { FGO_TIER_FILES } from './calculations'

type RawServant = FgoServant &
  Servant & {
    starGen: number
    cards: string[]
    skills: (FgoServant['skills'][number] & { coolDown: number[] })[]
  }
type RawSkill = RawServant['skills'][number]
type RawFunc = RawSkill['functions'][number]

/** The classes most enemies are of. */
const COMMON = ['saber', 'archer', 'lancer', 'rider', 'caster', 'assassin', 'berserker']
/** Two supports give these to a Noble Phantasm that clears a wave, and to one that hits a boss. */
const FARM = { atk: 0.4, card: 1, np: 0.3, charge: 1 }
const BOSS = { atk: 0.4, card: 0.6, np: 0.3, crit: 0.5, charge: 0.5, def: 0.2 }
/** Craft Essences to choose from: a full start, a half start, or damage alone. */
const ESSENCES = [
  { charge: 0.8, np: 0, atk: 2000 },
  { charge: 0.5, np: 0.25, atk: 1500 },
  { charge: 0, np: 0.8, atk: 2400 }
]
const OWN_CHARGE_APPEND = 2
const WAVES = 3
/** A trait nobody chose the enemy for is met more often than its share: who has it is brought against it. */
const CHOSEN = 0.25
/** States of the enemy are put there by the team, but not always. */
const STATE = 0.6

const num = (v: unknown): number => (typeof v === 'number' ? v : 0)
const sum = (list: number[]): number => list.reduce((a, b) => a + b, 0)

/** The same bench with each effect as strong as the part of `turns` it is there for. */
const lasting = (bench: FgoBench, turns: number): FgoBench => {
  const shorten = <T extends { effects: FgoBench['passives'][number]['effects'] }>(s: T): T => ({
    ...s,
    effects: s.effects.map((e) =>
      e.turns && e.turns < turns && e.stat !== 'charge'
        ? { ...e, values: e.values.map((l) => l.map((v) => (v * e.turns!) / turns)) }
        : e
    )
  })
  return { ...bench, skills: bench.skills.map((v) => v.map(shorten)) }
}

/** What the class is worth: mostly brought where it is strong, sometimes against anybody. */
function classWorth(bench: FgoBench): number {
  const against = COMMON.map((c) => bench.classes[c] ?? 1)
  return 0.5 * Math.max(...against) + (0.5 * sum(against)) / against.length
}

function traitWorth(bench: FgoBench, b: FgoBuild, share: Map<string, number>): number {
  const traits = traitsFor(bench, b)
  if (traits.length === 0) return 0
  const each = traits.map((t) => {
    if (/^buff|Buff$/.test(t)) return STATE
    const met = share.get(t) ?? 0
    return met + (1 - met) * CHOSEN
  })
  return sum(each) / each.length
}

/** Damage with the traits of the enemy counted for as often as they are met. */
function withTraits(
  bench: FgoBench,
  b: FgoBuild,
  share: Map<string, number>,
  worth: (b: FgoBuild) => number
): number {
  const plain = worth({ ...b, enemyTraits: [] })
  const part = traitWorth(bench, b, share)
  if (part === 0) return plain
  const full = worth({ ...b, enemyTraits: traitsFor(bench, b) })
  return Math.max(1, plain) ** (1 - part) * Math.max(1, full) ** part
}

function buildFor(bench: FgoBench, np?: string): FgoBuild {
  const first = startFgo(bench)
  const b = np ? { ...first, np } : first
  const each = npOf(bench, b)?.damage?.each
  return {
    ...b,
    enemyClass: '',
    enemyAttribute: '',
    appends: bench.appends.map((a) => (a.slot === OWN_CHARGE_APPEND ? 10 : 0)),
    count: each ? each.most / 2 : 0,
    hpLeft: 0.6,
    critChance: 0.4,
    // a state of its own is what the kit is played around
    on: Object.fromEntries(
      [...bench.skills.flat(), ...bench.nps, ...bench.passives]
        .flatMap((s) => s.effects)
        .filter((e) => e.when === 'in a state of its own')
        .map((e) => [e.id, true])
    )
  }
}

/** Every option of the skills that have some, one at a time. */
const optionsOf = (bench: FgoBench, b: FgoBuild): FgoBuild[] => {
  const most = Math.max(
    0,
    ...bench.skills.flatMap((v) => v.at(-1)!.effects.map((e) => e.pick ?? 0))
  )
  return Array.from({ length: most + 1 }, (_, i) => ({ ...b, picks: b.picks.map(() => i) }))
}

const teamOf = (
  card: FgoCard,
  { card: up, ...rest }: { card: number } & FgoBuild['team']
): FgoBuild['team'] => ({ ...rest, ...(card === 'extra' ? {} : { [card]: up }) })

/** NP gauge of its own skills. */
const ownCharge = (bench: FgoBench, b: FgoBuild): number =>
  sum(
    effectsOf(bench, b)
      .filter((g) => g.on && g.effect.stat === 'charge' && g.kind !== 'np')
      .map((g) => g.value)
  )

/** Three waves, one Noble Phantasm each: as many as the gauge allows. */
export function farming(
  bench: FgoBench,
  share: Map<string, number>,
  more = 0,
  form?: string
): number {
  const long = lasting(bench, WAVES)
  const start = buildFor(bench, form)
  const np = npOf(bench, start)!
  let best = 0
  for (const option of optionsOf(bench, start))
    for (const ce of ESSENCES) {
      const b: FgoBuild = {
        ...option,
        turn: ['np', 'other', 'other'],
        fouAtk: start.fouAtk + ce.atk,
        team: { ...teamOf(np.card, FARM), np: FARM.np + ce.np, charge: 0 }
      }
      const damage = withTraits(long, b, share, (x) => calculateFgo(long, x).hits[0].average)
      const back = calculateFgo(long, b).gaugeAfter
      const gauge = ownCharge(bench, b) + more + FARM.charge + ce.charge + back * (WAVES - 1)
      const times = Math.min(WAVES, gauge)
      // part of a gauge still helps: a friend or a card can fill it
      const uses = Math.floor(times) + (times % 1) * 0.6
      best = Math.max(best, damage * Math.max(0.5, uses))
    }
  return best * classWorth(bench)
}

/** A boss: the turn everything is used in, then two more. */
export function boss(
  bench: FgoBench,
  share: Map<string, number>,
  more = 0,
  form?: string,
  crit = 0.4
): number {
  const long = lasting(bench, WAVES)
  const start = buildFor(bench, form)
  const np = npOf(bench, start)!
  let best = 0
  for (const option of optionsOf(bench, start))
    for (const ce of ESSENCES) {
      const b: FgoBuild = {
        ...option,
        critChance: crit,
        enemies: 1,
        fouAtk: start.fouAtk + ce.atk,
        team: {
          ...teamOf(np.card, BOSS),
          np: BOSS.np + ce.np,
          charge: BOSS.charge + more + ce.charge
        }
      }
      const now = calculateFgo(bench, b)
      const ready = Math.min(1, now.gaugeBefore)
      const turn = withTraits(bench, b, share, (x) => calculateFgo(bench, x).total)
      const later = withTraits(long, b, share, (x) => calculateFgo(long, x).total)
      const cards = withTraits(
        long,
        { ...b, turn: [b.turn[1], b.turn[2], 'other'] },
        share,
        (x) => calculateFgo(long, x).total
      )
      // a skill the first Noble Phantasm did not need is kept for the second; two turns of cards fill about half
      const spare = Math.max(0, ownCharge(bench, b) + num(b.team.charge) - 1)
      const again = Math.min(1, now.gaugeAfter + spare + 0.4)
      const total =
        turn * (0.5 + ready / 2) + cards + later * again * 0.7 + cards * (1 - again) * 0.7
      best = Math.max(best, total)
    }
  return best * classWorth(bench)
}

/** The skills as they are in the end, one for each place. */
function lastSkills(s: RawServant): RawSkill[] {
  const slots = new Map<number, RawSkill>()
  for (const k of [...s.skills].sort((a, b) => a.priority - b.priority)) slots.set(k.num, k)
  return [...slots.values()]
}

/** NP gauge that comes in other ways than at once: every turn, for each enemy, or by changing form. */
export function moreGauge(s: RawServant): number {
  const last = lastSkills(s)
  let total = 0
  for (const f of last.flatMap((k) => k.functions)) {
    const v = f.svals.at(-1)
    if (!v || v.EventId || !['self', 'ptAll', 'ptOne', 'ptFull'].includes(f.funcTargetType))
      continue
    if (f.buffs.some((b) => b.type === 'regainNp'))
      total += (num(v.Value) / 10_000) * Math.min(WAVES, num(v.Turn) || WAVES)
    if (f.funcType === 'gainNpFromTargets' || f.funcType === 'gainNpTargetSum')
      total += (num(v.Value) / 10_000) * 3
  }
  // the skill that changes the form is another one afterwards
  for (const k of s.skills)
    if (!last.includes(k) && k.functions.some((f) => f.funcType === 'transformServant'))
      total += sum(
        k.functions
          .filter((f) => f.funcType === 'gainNp')
          .map((f) => num(f.svals.at(-1)?.Value) / 10_000)
      )
  return total
}

/**
 * Part of its cards that are critical hits: what a team gives to anybody, its own rate, the stars it draws to its
 * cards, and those it makes with its skills and its cards.
 */
export function critOf(s: RawServant, cards: Record<string, { adjustCritical: number }>): number {
  let rate = 0.3
  let stars = 0
  let draws = 0
  for (const f of lastSkills(s).flatMap((k) => k.functions)) {
    const v = f.svals.at(-1)
    if (!v || v.EventId || f.funcquestTvals.length) continue
    if (!['self', 'ptAll', 'ptOne', 'ptFull'].includes(f.funcTargetType)) continue
    if (f.funcType === 'gainStar') stars += num(v.Value) / WAVES
    const lasts = Math.min(WAVES, num(v.Turn) || WAVES) / WAVES
    for (const b of f.buffs) {
      // for one kind of card
      const part = b.ckSelfIndv.length ? 0.4 : 1
      if (b.type === 'upCriticalrate') rate += (num(v.Value) / 1000) * lasts * part
      if (b.type === 'regainStar') stars += num(v.Value) * lasts
      if (b.type === 'upStarweight') draws = Math.max(draws, 0.2 * lasts * part)
    }
  }
  for (const c of s.cards) {
    const hits = s.hitsDistribution[c]?.length ?? 0
    const each = (num(s.starGen) + (cards[c]?.adjustCritical ?? 0)) / 1000
    // three of its five cards are played
    stars += hits * Math.min(3, each) * (3 / Math.max(3, s.cards.length)) * 0.6
  }
  return Math.min(0.9, rate + draws + stars / 100)
}

/** Kits that turn on something the damage of a turn does not show. */
function doubtOf(s: RawServant, bench: FgoBench, form?: string): string | undefined {
  const all = lastSkills(s).flatMap((k) => k.functions)
  if (all.some((f) => f.funcType === 'cardReset'))
    return 'It deals new cards in the same turn, which is not counted.'
  if (all.some((f) => f.buffs.some((b) => /^commandattack\w*Function/.test(b.type))))
    return 'Its cards do something more when they hit, which is not counted.'
  const np = bench.nps.find((n) => n.id === form)
  if (np?.left.some((l) => l.startsWith('Its damage grows')))
    return 'Its Noble Phantasm grows with something that is not counted.'
  if (
    all.some(
      (f) => /^gainNp.+Sum$|^gainMultiplyNp$/.test(f.funcType) && f.funcType !== 'gainNpTargetSum'
    )
  )
    return 'Its NP gauge depends on something that is not counted.'
  return undefined
}

const ALLIES = new Set(['ptAll', 'ptFull', 'ptOne', 'ptOther', 'ptOneOther', 'ptOtherFull'])
const ENEMIES = new Set(['enemy', 'enemyAll', 'enemyFull'])
const CARD_OF: Record<string, 'arts' | 'buster' | 'quick'> = {
  cardArts: 'arts',
  cardBuster: 'buster',
  cardQuick: 'quick'
}

interface Given {
  atk: number
  power: number
  np: number
  crit: number
  charge: number
  card: Record<'arts' | 'buster' | 'quick', number>
  /** all the rest: safety, stars, cooldowns, enemies held back */
  other: number
}

/** What a skill or a Noble Phantasm gives to an ally that deals the damage. */
function add(to: Given, f: RawFunc, often: number, cooldown: number, level: number): void {
  const ally = ALLIES.has(f.funcTargetType)
  const enemy = ENEMIES.has(f.funcTargetType)
  const v = f.svals[Math.min(level, f.svals.length) - 1]
  if (!v || (!ally && !enemy) || v.EventId) return
  if (f.funcquestTvals.length) return
  // only for some allies
  const few = ally && f.functvals.length > 0 ? 0.4 : 1
  const all = f.funcTargetType !== 'ptOne' && f.funcTargetType !== 'enemy'
  const rate = Math.min(1, Math.abs(num(v.Rate) || 1000) / 1000)
  const turns = num(v.Turn) > 0 ? num(v.Turn) : 3
  // half for a short fight, half for a long one
  const up = 0.5 * Math.min(1, turns / 3) + 0.5 * Math.min(1, turns / cooldown)
  const part = often * few * rate
  const value = num(v.Value)
  const once = part * (0.6 + 0.4 * Math.min(1, 5 / cooldown))
  if (ally) {
    if (f.funcType === 'gainNp') to.charge += (value / 10_000) * once
    else if (f.funcType === 'gainHp') to.other += (value / 10_000) * 0.2 * once * (all ? 1.5 : 1)
    else if (f.funcType === 'shortenSkill') to.other += 0.08 * value * once
    else if (f.funcType === 'subState') to.other += 0.02 * once
  } else if (f.funcType === 'delayNpturn') to.other += 0.04 * once
  else if (f.funcType === 'lossNp') to.other += 0.03 * once
  for (const b of f.buffs) {
    const much = (value / 1000) * part * up
    if (enemy) {
      if (b.type === 'downDefence') to.atk += much
      else if (b.type === 'downDefencecommandall') {
        for (const t of b.ckOpIndv) if (CARD_OF[t.name]) to.card[CARD_OF[t.name]] += much
      } else if (b.type === 'donotAct' || b.type === 'donotNoble') to.other += 0.05 * once
      else if (b.type === 'downAtk') to.other += 0.2 * much
      continue
    }
    switch (b.type) {
      case 'upAtk':
        to.atk += much
        break
      case 'upCommandall': {
        const named = b.ckSelfIndv.flatMap((t) => CARD_OF[t.name] ?? [])
        for (const c of named.length ? named : (['arts', 'buster', 'quick'] as const))
          to.card[c] += much
        break
      }
      case 'upDamage':
      case 'upDamageIndividuality':
        // against one trait only
        to.power += much * (b.ckOpIndv.length ? 0.35 : 1)
        break
      case 'upNpdamage':
        to.np += much
        break
      case 'upCriticaldamage':
        to.crit += much
        break
      case 'upDropnp':
        to.charge += much * 0.3
        break
      case 'regainNp':
        to.charge += (value / 10_000) * Math.min(3, turns) * once
        break
      case 'upChagetd':
        to.other += 0.04 * once
        break
      case 'upCriticalpoint':
      case 'regainStar':
        to.other += 0.03 * once
        break
      case 'upCriticalrate':
        to.other += 0.15 * much
        break
      case 'upDefence':
        to.other += 0.4 * much
        break
      case 'invincible':
      case 'avoidance':
      case 'specialInvincible':
        to.other += (all ? 0.14 : 0.07) * once
        break
      case 'guts':
      case 'avoidState':
        to.other += (all ? 0.08 : 0.04) * once
        break
      case 'regainHp':
      case 'addMaxhp':
        to.other += (value / 10_000) * 0.2 * once
        break
    }
  }
}

/** How much an ally gains: 0.5 is about half as much damage again. */
export function helpOf(s: RawServant, npLevel: number): number {
  const to: Given = {
    atk: 0,
    power: 0,
    np: 0,
    crit: 0,
    charge: 0,
    card: { arts: 0, buster: 0, quick: 0 },
    other: 0
  }
  for (const k of lastSkills(s))
    for (const f of k.functions) add(to, f, 1, k.coolDown.at(-1) ?? 6, 10)
  const np = [...s.noblePhantasms].sort((a, b) => a.priority - b.priority).at(-1)
  // it needs its own gauge, that nobody else fills
  for (const f of np?.functions ?? []) add(to, f, 0.6, 4, npLevel)
  const card = Math.max(to.card.arts, to.card.buster, to.card.quick)
  return (
    Math.log((1.6 + to.atk) / 1.6) +
    Math.log((1.7 + card) / 1.7) +
    Math.log((1.8 + to.power + to.np) / 1.8) +
    0.12 * to.crit +
    // another Noble Phantasm of the three a fight has
    0.9 * Math.min(1, to.charge) +
    to.other
  )
}

/** How common each trait is among the Servants, which most enemies that matter are. */
function sharesOf(servants: RawServant[]): Map<string, number> {
  const share = new Map<string, number>()
  for (const s of servants)
    for (const t of new Set(s.traits.map((x) => x.name)))
      share.set(t, (share.get(t) ?? 0) + 1 / servants.length)
  return share
}

export function rankFgo([list, ...texts]: string[]): Scored[] {
  const servants = (JSON.parse(list) as RawServant[]).filter(
    (s) => s.collectionNo > 0 && (s.type === 'normal' || s.type === 'heroine')
  )
  const files = {
    nice_equip: [],
    ...Object.fromEntries(FGO_TIER_FILES.map((n, i) => [n, JSON.parse(texts[i]) as unknown]))
  } as unknown as FgoFiles
  const names = servantNames([...servants].sort((a, b) => a.collectionNo - b.collectionNo))
  const share = sharesOf(servants)
  const firstCards = Object.fromEntries(
    Object.entries(files.NiceCard).map(([id, places]) => [id, Object.values(places)[0]])
  )
  const out: Scored[] = []
  const helpers: (Scored & { pure: boolean })[] = []
  for (const s of servants) {
    const bench = fgoBench(files, s)
    const b = startFgo(bench)
    const help = helpOf(s, b.npLevel)
    const more = moreGauge(s)
    const crit = critOf(s, firstCards)
    const base = { id: String(s.collectionNo), name: names.get(s.collectionNo)! }
    const best = new Map<string, Scored>()
    const add = (mode: string, damage: number, form?: string): void => {
      const score = Math.log(damage) + 0.35 * help
      if (score <= (best.get(mode)?.score ?? -Infinity)) return
      const doubt = doubtOf(s, bench, form)
      best.set(mode, { ...base, mode, score, ...(doubt && { doubt }) })
    }
    // some change their Noble Phantasm with their form
    const forms = new Map(bench.nps.map((n) => [`${n.card}${n.damage?.all}`, n]))
    for (const np of forms.values())
      if (np.damage?.all) add('Damage to all enemies', farming(bench, share, more, np.id), np.id)
      else if (np.damage) add('Damage to one enemy', boss(bench, share, more, np.id, crit), np.id)
    // a Noble Phantasm that only makes its own cards stronger
    const own = s.noblePhantasms.every((n) => n.functions.every((f) => f.funcTargetType === 'self'))
    if (best.size === 0 && own && help < 0.25)
      add('Damage to one enemy', boss(bench, share, more, undefined, crit))
    out.push(...best.values())
    helpers.push({ ...base, mode: 'Support', score: help, pure: best.size === 0 })
  }
  // who deals damage is a support too when it helps more than most of those that do nothing else
  const pure = helpers.filter((h) => h.pure).map((h) => h.score)
  const enough = pure.sort((a, b) => a - b)[Math.floor(pure.length / 2)] ?? Infinity
  for (const { pure: only, ...h } of helpers) if (only || h.score >= enough) out.push(h)
  return out
}
