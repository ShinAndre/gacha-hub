import type { Scored } from './calculated'

// Limbus Company: every identity fights eight turns against one enemy, by the rules of the game. The data leaves out what
// is at its usual value: a skill without a power has 4, one without a weight hits one enemy.

export interface Quantity {
  kind: string
  who?: string
  status?: string
  field?: 'potency' | 'count'
}
export interface Value {
  base?: number
  per?: {
    q: Quantity
    q2?: Quantity | null
    qx?: Quantity[]
    every?: number
    amount?: number
  } | null
  min?: number | null
  max?: number | null
}
export interface Condition {
  kind: string
  not?: boolean
  who?: string
  q?: Quantity | null
  q2?: Quantity | null
  op?: string
  value?: number
  status?: string
}
export interface Action {
  kind: string
  who?: string
  status?: string
  stat?: string
  potency?: Value
  amount?: Value
  count?: number
  hpMode?: string
  dmgType?: string | null
}
export interface Rule {
  trigger: string
  conditions?: Condition[]
  actions?: Action[]
  perTurn?: number
  perEncounter?: number
}
interface Coin {
  kind?: string
  power?: number | null
  effects?: Rule[]
}
export interface Skill {
  kind?: string
  slot?: 'S1' | 'S2' | 'S3'
  dmgType?: string
  basePower?: number
  coinPower?: number
  coins: Coin[]
  levelMod?: number
  atkWeight?: number
  amount?: number
  effects?: Rule[]
  notes?: string
}
interface Passive {
  kind?: string
  reqMode?: string
  effects?: Rule[]
  notes?: string
}
export interface Identity {
  name: string
  hp?: number
  speedMin?: number
  speedMax?: number
  defenseMod?: number
  staggerThresholds?: number[]
  resist?: Record<string, number>
  skills: Skill[]
  defense?: Skill[]
  passives?: Passive[]
}

export interface Parts {
  damage: number
  clash: number
  tough: number
  help: number
}

/** What is played in the eight turns: of the skills drawn, the stronger are kept and the first goes most often. */
const TURNS = ['S1', 'S2', 'S1', 'S3', 'S2', 'S1', 'S2', 'S3'] as const
/** Damage of one more of a status on the enemy over the turns to come: the others hit it too. */
export const WORTH: Record<string, [potency: number, count: number]> = {
  RUPTURE: [3.5, 7],
  BLEED: [3.5, 7],
  BURN: [3, 6],
  SINKING: [2.2, 4.5],
  TREMOR: [1.6, 3]
}
/** What the others have already put on the enemy, as those that ask for it are played with those that bring it. */
const TEAM = { potency: 7, count: 3, more: 1.2 }
/** Roll of an enemy in a clash, and how far apart rolls lie. */
const ENEMY = { roll: 17, spread: 3.5, speed: 4.5 }
/** Part of the attacks nothing stands against. */
const FREE = 0.4

const lines = (notes = ''): string[] =>
  notes
    .split('\n')
    .slice(1)
    .map((l) => l.replace(/^[•\s-]+/, ''))

/** What a sentence the data has no rule for gives: more damage and power, in parts of what it says, as it asks for something. */
export function wordsOf(text: string): {
  damage: number
  power: number
  clash: number
  sp: number
  reuse: number
} {
  const part = /\b(?:(?:if|when|against|for every|upon|after|on clash win)\b|at \d+\+)/i.test(text)
    ? 0.55
    : 0.9
  const top = /max(?:imum)? \+?(\d+)%/i.exec(text)
  const said =
    /\bdeals? (?:an additional )?\+?(\d+(?:\.\d+)?)% (?:more )?damage|\+(\d+(?:\.\d+)?)% damage/i.exec(
      text
    )
  const up = said
    ? Number(top?.[1] ?? said[1] ?? said[2])
    : top && /damage/i.test(text) && !/takes?|HP/.test(text)
      ? Number(top[1])
      : 0
  const number = (found: RegExp): number => {
    const max = /max \+?(\d+)\b(?!%| times)/i.exec(text)
    const n = Number(found.exec(text)?.[1] ?? 0)
    return n && max ? Math.min(6, Number(max[1])) : n
  }
  return {
    damage: Math.min(1.5, up / 100) * part,
    power: number(/(?:coin|final) power \+(\d+)/i) * part,
    clash: number(/clash power \+(\d+)/i) * part,
    sp: Number(/heals? (\d+) SP/i.exec(text)?.[1] ?? 0) * part,
    reuse: /\breuse/i.test(text) && !/cannot|consumes/i.test(text) ? part : 0
  }
}
/** What a sentence hands to the others, in points of a status: "apply 2 Poise to 1 ally (max 5 times)". */
export function givesOf(text: string): number {
  const said =
    /\b(?:give|apply|gains?) \+?(\d+) (?:more |additional )?(?:Poise|Haste|Charge|Attack Power Up|(?:\w+ )?(?:DMG|Damage) Up|Protection|Offense Level Up|Defense Level Up)/i.exec(
      text
    )
  if (!said) return 0
  const often = Math.min(
    5,
    Number(/max (\d+) times|\((\d+) times per turn/i.exec(text)?.slice(1).find(Boolean) ?? 1)
  )
  return Number(said[1]) * often * (/\ball allies|all other allies/i.test(text) ? 2 : 1) * 0.7
}
const forOthers = (text: string): boolean =>
  /\ball(y|ies|ied)\b/i.test(text) && !/^this unit|deals? .*for every .*all/i.test(text)

interface Status {
  p: number
  c: number
}

export function fight(o: Identity): Parts {
  const mine = new Map<string, Status>()
  const theirs = new Map<string, Status>()
  let sp = 15
  let status = 0
  let help = 0
  let guard = 0
  let damage = 0
  let clashes = 0
  let turn = 0
  const spent = new Map<Rule, { turn: number; now: number; all: number }>()
  const speed = ((o.speedMin ?? 3) + (o.speedMax ?? 6)) / 2
  const has = (who: string | undefined, name = 'BURN'): Status => {
    const own = (who === 'self' ? mine : theirs).get(name) ?? { p: 0, c: 0 }
    if (who === 'self' || !WORTH[name]) return own
    const team = TEAM.potency + turn * TEAM.more
    return { p: own.p + team, c: own.c + TEAM.count }
  }
  const amountOf = (q: Quantity): number => {
    const who = q.who ?? 'self'
    const s = has(who, q.status)
    switch (q.kind) {
      case 'statusPotency':
        // a status of its own kind has one number, kept as either
        return WORTH[q.status ?? 'BURN'] || q.status === 'POISE' || q.status === 'CHARGE'
          ? s.p
          : Math.max(s.p, s.c)
      case 'statusCount':
        return q.status === 'CHARGE' || WORTH[q.status ?? 'BURN'] || q.status === 'POISE'
          ? s.c
          : Math.max(s.p, s.c)
      case 'speed':
        return who === 'self' ? speed + has('self', 'HASTE').c : ENEMY.speed
      case 'speedDiff':
        return Math.max(0, speed + has('self', 'HASTE').c - ENEMY.speed + has('target', 'BIND').c)
      case 'sp':
        return who === 'self' ? sp : 0
      case 'hpPct':
        return who === 'self' ? 75 : 55
      case 'hpMissingPct':
        return who === 'self' ? 25 : 45
      case 'negativeEffects':
        return 4
      default:
        return 1
    }
  }
  /** A status only this identity has, that the data does not say how it gets: it is taken to have half of it. */
  const unknown = (q?: Quantity | null): boolean =>
    Boolean(q?.status?.startsWith('G_')) && amountOf(q!) === 0
  const valueOf = (v: Value | undefined, usual: number): number => {
    if (!v) return usual
    let n = v.base ?? 0
    if (v.per) {
      const all = [v.per.q, v.per.q2, ...(v.per.qx ?? [])].flatMap((q) => (q ? [amountOf(q)] : []))
      if (v.max && unknown(v.per.q) && !v.per.q2) return v.max / 2
      n += Math.floor(all.reduce((a, b) => a + b, 0) / (v.per.every ?? 1)) * (v.per.amount ?? 1)
    }
    return Math.min(v.max ?? Infinity, Math.max(v.min ?? -Infinity, n))
  }
  interface Now {
    heads: number
    crit: number
    won: number
  }
  const holds = (c: Condition, now: Now): number => {
    const yes = ((): number => {
      switch (c.kind) {
        case 'compare': {
          if (unknown(c.q) && !c.q2) return 0.5
          const a = (c.q ? amountOf(c.q) : 0) + (c.q2 ? amountOf(c.q2) : 0)
          const b = c.value ?? 1
          const ops: Record<string, boolean> = {
            '>=': a >= b,
            '<=': a <= b,
            '>': a > b,
            '<': a < b,
            '==': a === b,
            '!=': a !== b
          }
          // what is nearly there is there some of the time
          if ((c.op ?? '>=') === '>=' && a < b && b > 0) return Math.max(0, (a / b - 0.6) * 1.5)
          return ops[c.op ?? '>='] ? 1 : 0
        }
        case 'hasStatus': {
          const s = has(c.who ?? 'target', c.status)
          return c.status?.startsWith('G_')
            ? Math.max(0.5, Math.min(1, s.p + s.c))
            : Math.min(1, s.p + s.c)
        }
        case 'isStaggered':
          return 0.25
        case 'isHeads':
          return now.heads
        case 'isTails':
          return 1 - now.heads
        case 'isCrit':
          return now.crit
        case 'clashWon':
          return now.won
        case 'chance':
          return (c.value ?? 100) / 100
        default:
          return 0.5
      }
    })()
    return c.not ? 1 - yes : yes
  }
  const chance = (trigger: string, now: Now): number => {
    if (/crit/i.test(trigger)) return now.crit
    if (/^headsHit|^onHeads/.test(trigger)) return now.heads
    if (/^tails/.test(trigger)) return 1 - now.heads
    if (/clashWin/i.test(trigger)) return now.won * (1 - FREE)
    if (/clashLose/i.test(trigger)) return (1 - now.won) * (1 - FREE)
    if (/unopposed/i.test(trigger)) return FREE
    if (/onKill/i.test(trigger)) return 0.2
    if (/Death/.test(trigger)) return 0.05
    return 1
  }

  interface Bonus {
    base: number
    coin: number
    final: number
    clash: number
    more: number
    critDmg: number
    reuse: number
  }
  const none = (): Bonus => ({
    base: 0,
    coin: 0,
    final: 0,
    clash: 0,
    more: 0,
    critDmg: 0,
    reuse: 0
  })
  /** Does what a rule says, `times` of the time; what it adds to the attack goes to `to`. */
  const apply = (rule: Rule, now: Now, to: Bonus, times = 1): void => {
    let p = times * chance(rule.trigger, now)
    for (const c of rule.conditions ?? []) p *= holds(c, now)
    if (p <= 0) return
    if (rule.perTurn || rule.perEncounter) {
      const used = spent.get(rule) ?? { turn, now: 0, all: 0 }
      if (used.turn !== turn) Object.assign(used, { turn, now: 0 })
      p = Math.min(
        p,
        (rule.perTurn || Infinity) - used.now,
        (rule.perEncounter || Infinity) - used.all
      )
      if (p <= 0) return
      used.now += p
      used.all += p
      spent.set(rule, used)
    }
    for (const a of rule.actions ?? []) {
      const n = valueOf(a.amount, 1) * p
      const potency = valueOf(a.potency, 0) * p
      const who = a.who ?? 'target'
      const name = a.status ?? 'BURN'
      const others = /all/i.test(who)
      if (a.kind === 'mod') {
        const stat = a.stat ?? 'dmgDealt'
        if (stat === 'coinPower') to.coin += n
        else if (stat === 'basePower') to.base += n
        else if (stat === 'finalPower') to.final += n
        else if (stat === 'clashPower') to.clash += n
        else if (stat === 'critDmg') to.critDmg += n / 100
        else if (stat === 'dmgDealt') to.more += n / 100
        else if (stat === 'dmgTaken' && who === 'self') guard -= n / 100
      } else if (a.kind === 'inflict' || a.kind === 'reduceStatus' || a.kind === 'removeStatus') {
        const less = a.kind !== 'inflict'
        if (!less && /^(FRAGILE|(SLASH|PIERCE|BLUNT)_FRAGILITY)$/.test(name) && who !== 'self')
          help += n * 2.5
        else if (!less && /^(DEFENSE_LEVEL_DOWN|DAMAGE_TAKEN_UP)$/.test(name) && who !== 'self')
          help += n * 0.9
        else if (
          !less &&
          /^(ATTACK_POWER_DOWN|OFFENSE_LEVEL_DOWN|PARALYZE|BIND|DAMAGE_DOWN)$/.test(name) &&
          who !== 'self'
        )
          guard += n * (name === 'ATTACK_POWER_DOWN' ? 0.05 : 0.02)
        else if (!less && /_UP$|HASTE|POISE|CHARGE/.test(name) && others) help += (n + potency) * 2
        if (!less && who !== 'self' && !others && WORTH[name])
          status +=
            potency * WORTH[name][0] + n * WORTH[name][1] * (a.potency && !a.amount ? 0.3 : 1)
        const list = who === 'self' ? mine : theirs
        const old = list.get(name) ?? { p: 0, c: 0 }
        if (a.kind === 'removeStatus') list.set(name, { p: old.p * (1 - p), c: old.c * (1 - p) })
        else {
          const sign = less ? -1 : 1
          // a potency brings a count of one with it
          const c = Math.max(potency > 0 && !less ? 1 : 0, Math.min(99, old.c + sign * n))
          list.set(name, {
            p: Math.max(name === 'POISE' && c > 0 ? 1 : 0, Math.min(99, old.p + sign * potency)),
            c
          })
        }
      } else if (a.kind === 'tremorBurst') status += (has('target', 'TREMOR').p * 0.8 + 3) * n
      else if (a.kind === 'triggerStatus') status += 8 * n
      else if (a.kind === 'healSp') sp += who === 'self' ? n : 0
      else if (a.kind === 'loseSp') sp -= who === 'self' ? n : 0
      else if (a.kind === 'healHp' || a.kind === 'shield')
        guard += (a.hpMode === 'pctMax' ? n / 100 : n / 230) * (others ? 3 : 1)
      else if (a.kind === 'fixedDamage') damage += n
      else if (a.kind === 'raiseStaggerThreshold' && who !== 'self') status += n * 0.5
      else if (a.kind === 'reuseCoin') to.reuse += p
    }
  }

  const passives = (o.passives ?? []).filter((x) => x.kind !== 'support')
  const always = none()
  for (const passive of passives) {
    // most ask for a sin the team has at hand
    const there = passive.reqMode && passive.reqMode !== 'none' ? 0.8 : 1
    for (const l of lines(passive.notes)) {
      const w = wordsOf(l)
      if (forOthers(l)) {
        help += there * (w.damage * 45 + w.power * 5 + w.clash * 2 + w.sp * 0.5 + givesOf(l) * 4)
        continue
      }
      always.more += w.damage * there
      always.final += w.power * there
      always.clash += w.clash * there
      sp += w.sp * there
      if (/takes? -(\d+)% damage/i.test(l))
        guard += (Number(/-(\d+)% damage/.exec(l)?.[1]) / 100) * there * 4
    }
  }

  const deckOf = (slot: string): Skill[] =>
    o.skills.filter((s, i) => (s.slot ?? ['S1', 'S2', 'S3'][i] ?? 'S3') === slot)
  const strength = (s: Skill): number =>
    (s.basePower ?? 4) * s.coins.length +
    ((s.coinPower ?? 4) * s.coins.length * (s.coins.length + 1)) / 2
  for (const slot of TURNS) {
    turn += 1
    sp = Math.max(-45, Math.min(45, sp))
    // a skill that turns into a stronger one does so once the fight is on
    const deck = deckOf(slot)
    if (!deck.length) continue
    const [first] = deck
    const skill =
      turn >= 4 ? deck.reduce((a, b) => (strength(b) > strength(a) ? b : a), first) : first
    const minus = (skill.coinPower ?? 4) < 0
    // those with coins that take power away are played with little sanity
    const heads = minus ? 0.25 : 0.5 + Math.max(0, sp) / 100
    const bonus = { ...always }
    const poise = has('self', 'POISE')
    const now: Now = { heads, crit: poise.c > 0 ? Math.min(1, poise.p * 0.05) : 0, won: 0.6 }
    const kit = passives.flatMap((x) => x.effects ?? [])
    const early = /^(always|onUse|combatStart|turnStart|beforeAttack|encounterStart|clashStart)$/
    for (const r of [...kit, ...(skill.effects ?? [])])
      if (early.test(r.trigger) && (r.trigger !== 'encounterStart' || turn === 1))
        apply(r, now, bonus)
    let clashOnly = 0
    for (const l of lines(skill.notes)) {
      const w = wordsOf(l)
      if (forOthers(l)) {
        help += w.damage * 12 + w.power * 2 + w.sp * 0.3 + givesOf(l)
        continue
      }
      // of one coin only, or of all
      const share = /^Coin \d/.test(l) ? 1 / skill.coins.length : 1
      bonus.more += w.damage * share
      bonus.final += w.power * share
      clashOnly += w.clash
      sp += w.sp
      bonus.reuse += w.reuse * (/^Coin \d/.test(l) ? 1 : 0.5)
    }
    bonus.final += has('self', 'ATTACK_POWER_UP').c
    bonus.more +=
      (has('self', `${skill.dmgType ?? 'SLASH'}_DMG_UP`).c + has('self', 'DAMAGE_UP').c) * 0.1

    const level = (skill.levelMod ?? 0) + has('self', 'OFFENSE_LEVEL_UP').c
    const base = (skill.basePower ?? 4) + bonus.base
    const each = (skill.coinPower ?? 4) + (minus ? -bonus.coin : bonus.coin)
    const roll = base + bonus.final + each * heads * skill.coins.length
    const clash = roll + bonus.clash + clashOnly + Math.max(0, level) / 3
    clashes += clash
    now.won = 1 / (1 + Math.exp((ENEMY.roll - clash) / ENEMY.spread))
    // coins that do not break hit even when the clash is lost
    const kept =
      skill.coins.filter((c) => c.kind && c.kind !== 'normal').length / skill.coins.length
    const lands = FREE + (1 - FREE) * (now.won + (1 - now.won) * (0.1 + 0.5 * kept))
    for (const r of [...kit, ...(skill.effects ?? [])])
      if (/clash(Win|Lose)|unopposed/i.test(r.trigger)) apply(r, now, bonus)

    let power = base + bonus.final
    let dealt = 0
    let hardest = 0
    for (const coin of skill.coins) {
      const own = none()
      for (const r of coin.effects ?? []) if (r.trigger === 'always') apply(r, now, own, lands)
      power += (coin.power ?? each) * heads
      const poisoned = has('self', 'POISE')
      now.crit = poisoned.c > 0 ? Math.min(1, poisoned.p * 0.05) : 0
      if (now.crit > 0) mine.set('POISE', { p: poisoned.p, c: Math.max(0, poisoned.c - now.crit) })
      const still =
        1 +
        level / (Math.abs(level) + 25) +
        now.crit * (0.2 + bonus.critDmg + own.critDmg) +
        0.06 * now.won
      const fragile =
        0.1 *
        (has('target', 'FRAGILE').c + has('target', `${skill.dmgType ?? 'SLASH'}_FRAGILITY`).c)
      const hit =
        Math.max(1, power + own.base + own.final + own.coin * heads) *
        still *
        (1 + bonus.more + own.more + fragile)
      const again = 1 + own.reuse
      dealt += hit * again
      hardest = Math.max(hardest, hit)
      for (const r of coin.effects ?? [])
        if (r.trigger !== 'always') apply(r, now, bonus, lands * again)
      for (const r of [...kit, ...(skill.effects ?? [])])
        if (/^(onHit|onCrit|headsHit|onHitDealt)/.test(r.trigger)) apply(r, now, bonus, lands)
    }
    dealt += hardest * Math.min(3, bonus.reuse)
    const many = 1 + Math.min(4, (skill.atkWeight ?? 1) - 1) * 0.3
    damage += dealt * lands * many
    for (const r of [...kit, ...(skill.effects ?? [])])
      if (
        /^(attackEnd|afterAttack|onKill|turnEnd|whenHit|coinAttackEnd|hitAfterClashWin)/.test(
          r.trigger
        )
      )
        apply(r, now, bonus, r.trigger === 'turnEnd' ? 1 : lands)
    sp += now.won * (1 - FREE) * 12
    // statuses with a count lose one each turn, the others are for one turn
    for (const list of [mine, theirs])
      for (const [name, s] of list) {
        if (name === 'POISE' && s.c <= 1) list.delete(name)
        else if (/^(POISE|CHARGE)$/.test(name) || WORTH[name])
          list.set(name, { p: s.p, c: Math.max(0, s.c - 1) })
        else if (!/^(G_|NAILS|AMMO)/.test(name)) list.delete(name)
      }
  }
  // counters hit too
  const counter = (o.defense ?? []).find((s) => s.kind === 'counter')
  if (counter) damage += strength(counter) * 0.6

  const resist = Object.values(o.resist ?? {})
  const taken = resist.length
    ? resist.reduce((a, x) => a + (x < 1 ? 1 + (x - 1) / 2 : x), 0) / resist.length
    : 1
  const def = (o.defenseMod ?? 0) / (Math.abs(o.defenseMod ?? 0) + 25)
  const evades = (o.defense ?? []).some((s) => s.kind === 'evade')
  const tough =
    ((o.hp ?? 230) * (1 + Math.max(-0.5, Math.min(1.5, guard / 4))) * (evades ? 1.12 : 1)) /
    (taken * (1 - def) * (1 + 0.06 * (o.staggerThresholds?.length ?? 2)))
  return {
    damage: Math.log((damage + status) / TURNS.length),
    clash: clashes / TURNS.length,
    tough: Math.log(tough),
    help: Math.log1p(help / TURNS.length)
  }
}

const WEIGHTS: Record<keyof Parts, number> = { damage: 0.65, clash: 0.15, tough: 0.08, help: 0.12 }

const slug = (name: string): string =>
  name
    .normalize('NFD')
    .replace(/[^ -~]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

export function rankLc([identities]: string[]): Scored[] {
  // the newest are there with their words before their numbers
  const known = (o: Identity): boolean =>
    o.skills.length > 0 &&
    o.skills.some((x) => (x.basePower ?? 4) !== 0 || (x.coinPower ?? 4) !== 0)
  const all = (JSON.parse(identities) as Identity[])
    .filter(known)
    .map((o) => ({ o, parts: fight(o) }))
  const keys = Object.keys(WEIGHTS) as (keyof Parts)[]
  const scale = Object.fromEntries(
    keys.map((k) => {
      const list = all.map((a) => a.parts[k])
      const mean = list.reduce((a, b) => a + b, 0) / list.length
      const wide = Math.sqrt(list.reduce((a, b) => a + (b - mean) ** 2, 0) / list.length) || 1
      return [k, [mean, wide]]
    })
  ) as Record<keyof Parts, [number, number]>
  return all.map(({ o, parts }): Scored => {
    const words = [...o.skills, ...(o.passives ?? [])].flatMap((x) => lines(x.notes)).length
    const rules = [...o.skills, ...(o.passives ?? [])].flatMap((x) => x.effects ?? []).length
    return {
      id: slug(o.name),
      name: o.name,
      mode: 'Overall',
      score: keys.reduce(
        (sum, k) => sum + (WEIGHTS[k] * (parts[k] - scale[k][0])) / scale[k][1],
        0
      ),
      ...(words > 12 && words > rules * 2
        ? { doubt: 'Much of what it does is only told in words, and counted in part.' }
        : {})
    }
  })
}
