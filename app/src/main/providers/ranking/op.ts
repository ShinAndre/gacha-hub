import { heroName, type Hero as Card } from '../op/data'
import type { Scored } from './calculated'

// OUTERPLANE: every hero plays its own turns, by the numbers of the game, next to three heroes that are the same for all.

interface Effect {
  type: string
  targetType: string
  createRate: number
  createType: string
  stat?: string
  applyingType?: string
  value?: number
  callerSkillType?: string
  targetSkillType?: string
  conditionType?: string
  conditionValue?: number
  turnDuration?: number
  tooltipId?: number
  cool?: number
}
interface Skill {
  type: string
  subType: string
  targetTeamType: string
  rangeType: string
  burstAP?: number[]
  levels: { damageFactor: number; buffIds: string[]; cool: number }[]
}
interface Hero {
  class: string
  subClass: string
  element: string
  baseStats: Record<string, { max: number }>
  evolution: { rewards: { stat: string; value: number }[] }[]
  skills: { id: string }[]
}
interface Buffs {
  buffs: Record<string, Effect[]>
  groups: Record<string, { buffIds: string[]; rates?: number[] }>
  tooltipGroups: Record<string, number[]>
}

export const MODES: Record<string, string> = {
  ATTACKER: 'DPS',
  BRUISER: 'DPS',
  WIZARD: 'DPS',
  VANGUARD: 'DPS',
  TACTICIAN: 'Support',
  ENCHANTER: 'Support',
  SWEEPER: 'Defender',
  PHALANX: 'Defender',
  RELIEVER: 'Healer',
  SAGE: 'Healer'
}

export type Gear = 'atk' | 'def' | 'hp'
export interface Parts {
  /** damage of the hero and what the others deal more thanks to it */
  damage: number
  /** what it can take */
  tough: number
  /** healing, shields and what the enemies do less */
  shelter: number
}

/** Beats: in one of them a hero with a Speed of 150 has one turn, and so has the enemy. */
const BEATS = 14
/** A hero that deals damage, with its equipment: what the help of the others is measured with. */
const ALLY = { atk: 4200, factor: 1.7, crit: 0.75, critDmg: 2.3, hp: 14000 }
/** Two of the three others deal damage. */
const DEALERS = 2
const ENEMY = { def: 1500, hits: 0.5 }
/** What the enemies take from the whole team in a beat, in parts of the HP of one hero. */
const BLOWS = 0.7
/** HP of an enemy, in turns of a hero that deals damage: what takes a part of it does less to the greatest bosses. */
const FOE_HP = 10
/** Part of the effects that get past the resistance of the enemy. */
const LANDS = 0.8
const BURSTS = ['SKT_BURST_1', 'SKT_BURST_2', 'SKT_BURST_3']

interface Active {
  e: Effect
  /** how likely it is there, or how many there are of it */
  p: number
  left: number
}

const mitigation = (def: number): number => 1 / (1 + Math.max(-0.99, def / 1000))

/** Heroes of the team an effect of the game is for, me among them or not. */
export function reach(target: string): { me: number; allies: number; dealers: number } {
  if (target.startsWith('ENEMY')) return { me: 0, allies: 0, dealers: 0 }
  if (target === 'ME') return { me: 1, allies: 0, dealers: 0 }
  if (target === 'ME_N_ONE') return { me: 1, allies: 1, dealers: 0.67 }
  if (target === 'MY_TEAM') return { me: 1, allies: 3, dealers: DEALERS }
  if (target === 'MY_TEAM_WITHOUT_ME') return { me: 0, allies: 3, dealers: DEALERS }
  if (/HIGHEST_ATK|ATTACKER|MAGE/.test(target)) return { me: 0, allies: 1, dealers: 1 }
  if (/LOWEST_HP|HIGHEST_MAXHP|PRIEST|DEAD/.test(target))
    return { me: 0.25, allies: 0.75, dealers: 0.25 }
  if (/ELEMENT/.test(target)) return { me: 0.5, allies: 1.5, dealers: 1 }
  if (/MY_TEAM|NEXT_CHAIN|TURN_OWNER/.test(target)) return { me: 0.25, allies: 0.75, dealers: 0.5 }
  return { me: 0, allies: 0, dealers: 0 }
}

export function heroStats(hero: Hero, gear: Gear): Record<string, number> {
  const got = (stat: string): number =>
    hero.evolution.reduce(
      (all, l) => l.rewards.reduce((sum, r) => (r.stat === stat ? sum + r.value : sum), all),
      0
    )
  const base = (key: string, stat: string): number => (hero.baseStats[key]?.max ?? 0) + got(stat)
  // all six stars are worth 30%, the equipment the same to all: one stat is its first
  const grown = (key: string, stat: string, first: boolean): number =>
    base(key, stat) * 1.3 * (first ? 2.2 : 1.4)
  return {
    ST_ATK: grown('Atk', 'ST_ATK', gear === 'atk') + (gear === 'atk' ? 700 : 300),
    ST_DEF: grown('Def', 'ST_DEF', gear === 'def') + (gear === 'def' ? 500 : 250),
    ST_HP: grown('HP', 'ST_HP', gear === 'hp') + (gear === 'hp' ? 3500 : 1500),
    ST_SPEED: base('Speed', 'ST_SPEED') + 30,
    ST_CRITICAL_RATE: base('CriticalRate', 'ST_CRITICAL_RATE') + 500,
    ST_CRITICAL_DMG_RATE: base('CriticalDMGRate', 'ST_CRITICAL_DMG_RATE') + 500,
    ST_BUFF_CHANCE: base('BuffChance', 'ST_BUFF_CHANCE') + 100,
    ST_BUFF_RESIST: base('BuffResist', 'ST_BUFF_RESIST'),
    ST_DMG_BOOST: got('ST_DMG_BOOST'),
    ST_DMG_REDUCE_RATE: got('ST_DMG_REDUCE_RATE'),
    ST_PIERCE_POWER_RATE: got('ST_PIERCE_POWER_RATE')
  }
}

export function play(
  hero: Hero,
  skills: Record<string, Skill>,
  exclusive: string[],
  { buffs, groups, tooltipGroups }: Buffs,
  o: { gear: Gear; foes: 1 | 4; burst: number }
): Parts {
  const { foes } = o
  const boss = foes === 1
  const mine = hero.skills.flatMap(({ id }) => (skills[id] ? [skills[id]] : []))
  const of = (type: string): Skill | undefined => mine.find((s) => s.type === type)
  const top = (s: Skill): Skill['levels'][number] => s.levels[s.levels.length - 1]
  const ids = new Set([...mine.flatMap((s) => top(s).buffIds), ...exclusive])
  const kit = [...ids].flatMap((id): Effect[] => {
    const e = buffs[id]?.at(-1)
    return e ? [e] : []
  })
  const calls = (e: Effect, type: string): boolean => {
    const callers = e.callerSkillType?.split(',') ?? ['SKT_ALL']
    return callers.includes('SKT_ALL') || callers.includes(type)
  }
  const base = heroStats(hero, o.gear)
  let own: Active[] = []
  let team: Active[] = []
  let enemy: Active[] = []

  /** How likely one of the effects with these numbers is there. */
  const there = (list: Active[], value: number, others: number): number => {
    if (value === 9996 || value === 9997 || value === 9998)
      return Math.max(
        others,
        Math.min(
          1,
          list.reduce((a, x) => a + x.p, 0)
        )
      )
    const wanted = [value, ...(tooltipGroups[String(value)] ?? [])]
    const found = list.filter((x) => x.e.tooltipId !== undefined && wanted.includes(x.e.tooltipId))
    return Math.min(1, Math.max(0, ...found.map((x) => x.p)))
  }
  const crit = (): number => Math.min(1, stat('ST_CRITICAL_RATE') / 1000)
  /** How often what an effect asks for is true. */
  const holds = (e: Effect): number => {
    const v = e.conditionValue ?? 0
    const foe = /^ENEMY/.test(e.targetType)
    switch (e.conditionType) {
      case undefined:
        return 1
      case 'CASTER_HAS_BUFF':
        return there(own, v, 0.6)
      case 'CASTER_HAS_NOT_BUFF':
        return 1 - there(own, v, 0.6)
      case 'OWNER_HAS_BUFF':
      case 'OWNER_HAS_ALL_BUFF':
      case 'OWNER_HAS_BUFF_N_NOT_FREEZE':
        return foe ? there(enemy, v, v === 9997 ? 0.7 : 0.3) : there([...own, ...team], v, 0.6)
      case 'OWNER_HAS_NOT_BUFF':
        return 1 - (foe ? there(enemy, v, v === 9997 ? 0.7 : 0.3) : there(own, v, 0.6))
      case 'TARGET_HAS_BUFF':
      case 'CASTER_ENEMY_TEAM_HAS_BUFF':
        return there(enemy, v, v === 9997 ? 0.7 : 0.3)
      case 'TARGET_HAS_NOT_BUFF':
        return 1 - there(enemy, v, v === 9997 ? 0.7 : 0.3)
      case 'TARGET_IS_BOSS':
        return boss ? 1 : 0
      case 'OWNER_IS_BOSS':
        return boss === foe ? 1 : 0
      case 'OWNER_KILL':
      case 'CASTER_KILL':
        return boss ? 0 : 0.3
      case 'CASTER_CRITICAL':
      case 'OWNER_CRITICAL':
        return crit()
      case 'CASTER_TEAM_CRITICAL':
      case 'CASTER_TOGETHER':
      case 'OWNER_TOGETHER':
      case 'CASTER_STACK_OVER':
        return 0.8
      case 'OWNER_ALONE':
      case 'CASTER_HPRATE_UNDER':
      case 'OWNER_HPRATE_UNDER':
        return 0.15
      case 'TARGET_HPRATE_UNDER':
      case 'TARGET_HPRATE_OVER':
        return 0.5
      // a hero is taken where its element is the better one
      case 'ATTACKER_ELEMENT_WIN':
        return 0.6
      case 'ATTACKER_ELEMENT_EQUAL':
        return 0.3
      case 'ATTACKER_ELEMENT_LOSE':
        return 0.1
      case 'TARGET_ELEMENT':
      case 'OWNER_ELEMENT':
        return e.targetType === 'ME' && e.conditionType === 'OWNER_ELEMENT' ? 1 : 0.5
      case 'TARGET_CLASS':
      case 'OWNER_CLASS':
      case 'CASTER_TEAM_ACTIVED_CLASS':
        return 0.4
      default:
        return 0.5
    }
  }

  /** The strongest of a kind counts, those that say so add up. */
  const summed = (list: Active[], name: string, rate: boolean): number => {
    let up = 0
    let down = 0
    let added = 0
    for (const { e, p } of list) {
      if (e.stat !== name || (e.applyingType === 'OAT_RATE') !== rate) continue
      const v = (e.value ?? 0) * p
      if (e.type === 'BT_STAT_PREMIUM' || e.type === 'BT_STACK_STAT') added += v
      else if (e.type === 'BT_STAT') {
        up = Math.max(up, v)
        down = Math.min(down, v)
      }
    }
    return up + down + added
  }
  const passive = (type: string): Active[] =>
    kit
      .filter((e) => /^(PASSIVE|SKILL_START|ON_SPAWN)/.test(e.createType) && calls(e, type))
      .filter((e) => (e.turnDuration ?? 0) <= 0 || e.createType === 'SKILL_START')
      .map((e) => ({ e, p: holds(e), left: Infinity }))
  let now: Active[] = passive('SKT_ALL')
  const stat = (name: string): number => {
    const list = [...now.filter((x) => reach(x.e.targetType).me > 0), ...own]
    return (base[name] ?? 0) * (1 + summed(list, name, true) / 1000) + summed(list, name, false)
  }
  const swap = kit.find((e) => e.type === 'BT_SWAP_STAT_ATTACK')
  const attack = (): number =>
    swap ? (stat(swap.stat ?? 'ST_ATK') * (swap.value ?? 1000)) / 1000 : stat('ST_ATK')
  /** What lies on the enemies, with what the hero does to them by being there. */
  const onFoes = (): Active[] => [...enemy, ...now.filter((x) => /^ENEMY/.test(x.e.targetType))]
  const foeDef = (pierce: number): number => {
    const cut = 1 + summed(onFoes(), 'ST_DEF', true) / 1000
    return ENEMY.def * Math.max(0, cut) * (1 - Math.min(1, pierce / 1000))
  }
  /** What the enemy takes more: marked, or its damage reduction taken away. */
  const open = (): number => {
    const marked = enemy.find((x) => x.e.type === 'BT_MARKING')?.p ?? 0
    return 1 + 0.15 * marked
  }
  const weak = (): number =>
    -onFoes().reduce(
      (a, x) =>
        x.e.type === 'BT_DMG_REDUCE' || x.e.stat === 'ST_DMG_REDUCE_RATE'
          ? a + Math.min(0, x.e.value ?? 0) * x.p
          : a,
      0
    )

  let damage = 0
  let help = 0
  let healed = 0
  let clock = 0
  let ap = stat('ST_ENTER_AP') || 0
  let resource = 0
  const cool: Record<string, number> = { SKT_SECOND: 0, SKT_ULTIMATE: 0 }
  const waits: Record<string, number> = {}

  /** Bonuses of one attack that depend on the hero or on who it hits. */
  const boost = (type: string): number => {
    let sum = stat('ST_DMG_BOOST') + weak()
    for (const { e, p } of [...now, ...own]) {
      if (!reach(e.targetType).me) continue
      const v = (e.value ?? 0) * p
      const amount = (name = 'ST_ATK'): number => Math.min(1000, (stat(name) * v) / 1000)
      if (e.type === 'BT_DMG' || e.type === 'BT_DMG_KILL_COUNT_STACK') sum += v
      else if (e.type === 'BT_DMG_TO_BOSS') sum += boss ? v : 0
      else if (e.type === 'BT_DMG_TARGET_BREAK') sum += v * 0.25
      else if (e.type === 'BT_DMG_OWNER_STAT' || e.type === 'BT_DMG_CASTER_STAT')
        sum += amount(e.stat)
      // much HP, as those have that it is for
      else if (e.type === 'BT_DMG_TARGET_STAT')
        sum += e.stat === 'ST_HP' ? Math.min(1000, v * 20) : v
      else if (e.type === 'BT_DMG_OWNER_LOST_HP_RATE') sum += v * 0.35
      else if (e.type === 'BT_DMG_TARGET_LOST_HP_RATE') sum += v * 0.5
      else if (e.type === 'BT_DMG_NOT_CRITICAL') sum += v * (1 - crit())
      else if (e.type === 'BT_DMG_ENEMY_TEAM_DECREASE') sum += v * (boss ? 3 : 0.5)
      else if (e.type === 'BT_DMG_OWNER_BUFF') sum += v * Math.min(4, 1 + own.length)
      else if (e.type === 'BT_DMG_OWNER_TEAM_BUFF') sum += v * Math.min(8, 3 + own.length)
      else if (e.type === 'BT_DMG_TARGET_DEBUFF' || e.type === 'BT_DMG_TARGET_DEBUFF_LIMIT')
        sum += v * Math.min(4, 1 + enemy.length)
      else if (e.type === 'BT_DMG_TARGET_BUFF') sum += v * 0.5
    }
    if (kit.some((e) => e.type === 'BT_DMG_ELEMENT_SUPERIORITY' && calls(e, type))) sum += 80
    return sum
  }
  const hit = (type: string, factor: number, all: boolean, two = false): number => {
    if (!factor) return 0
    now = passive(type)
    const c = crit()
    const rate = c * stat('ST_CRITICAL_DMG_RATE') + (1 - c) * 1000 + boost(type)
    const many = all ? foes : two ? Math.min(2, foes) : 1
    const dealt =
      attack() *
      (factor / 1000) *
      mitigation(foeDef(stat('ST_PIERCE_POWER_RATE'))) *
      open() *
      (Math.max(300, rate) / 1000)
    // those hit next to the first count for less: they are the weaker ones
    return dealt * (1 + (many - 1) * 0.6)
  }
  /** A turn of one of the others that deal damage. */
  const allyTurn = (): number => {
    const list = [...now.filter((x) => reach(x.e.targetType).dealers > 0), ...team]
    const s = (name: string, rate: boolean): number => summed(list, name, rate) / 1000
    const c = Math.min(1, ALLY.crit + s('ST_CRITICAL_RATE', false))
    const more = list.reduce(
      (a, { e, p }) => {
        if (e.type === 'BT_DMG') return a + ((e.value ?? 0) * p) / 1000
        if (e.type === 'BT_DMG_TARGET_BREAK') return a + ((e.value ?? 0) * p * 0.25) / 1000
        return a
      },
      s('ST_DMG_BOOST', false) + weak() / 1000
    )
    return (
      ALLY.atk *
      (1 + s('ST_ATK', true)) *
      ALLY.factor *
      mitigation(foeDef(summed(list, 'ST_PIERCE_POWER_RATE', false))) *
      open() *
      (c * (ALLY.critDmg + s('ST_CRITICAL_DMG_RATE', false)) + (1 - c) + more)
    )
  }
  now = []
  const plain = allyTurn()
  const fast = (): number => {
    const list = [...now.filter((x) => reach(x.e.targetType).dealers > 0), ...team]
    return 1 + summed(list, 'ST_SPEED', true) / 1000
  }

  const push = (list: Active[], e: Effect, p: number, longer = 0): Active[] => {
    const old = list.find((x) => x.e === e)
    const left = e.turnDuration && e.turnDuration > 0 ? e.turnDuration + longer : Infinity
    if (old) {
      old.p = Math.min(1, Math.max(old.p, p + old.p * (1 - p)))
      old.left = left
      return list
    }
    return [...list, { e, p, left }]
  }
  /** An effect happens, `times` of the time. Extra time for the hero is given back in turns. */
  const happen = (e: Effect, times: number, all: boolean): number => {
    const foe = /^ENEMY/.test(e.targetType)
    const p = times * Math.min(1, e.createRate / 1000) * holds(e)
    if (p <= 0) return 0
    const v = (e.value ?? 0) / 1000
    const at = reach(e.targetType)
    const hits = foe ? (/TEAM/.test(e.targetType) || all ? foes : 1) : 0
    if (foe) {
      const landed = p * Math.min(1, LANDS + stat('ST_BUFF_CHANCE') / 8000)
      const worse = kit.reduce(
        (a, x) =>
          /^BT_(BLEED|BURN|POISON|LIGHTNING)_ENHANCE$/.test(x.type) &&
          e.type.includes(x.type.split('_')[1])
            ? a + ((x.value ?? 0) / 1000) * holds(x)
            : a,
        1
      )
      if (/^BT_DOT_(BURN|BLEED|POISON|LIGHTNING|PUNISH)$/.test(e.type)) {
        const stops = e.type === 'BT_DOT_BURN' ? 1 : mitigation(foeDef(0))
        damage +=
          landed * hits * stat(e.stat ?? 'ST_ATK') * v * worse * stops * (e.turnDuration ?? 1)
      } else if (/^BT_REVERSE_HEAL_BASED/.test(e.type)) {
        // a part of the HP of the enemy, or of the numbers of the hero
        const from = e.type.includes('CASTER') ? stat(e.stat ?? 'ST_HP') : plain * FOE_HP
        damage += p * hits * v * from
      } else if (/^BT_DOT_/.test(e.type))
        damage += landed * hits * (e.turnDuration ?? 1) * ALLY.atk * 0.35
      else if (/^BT_IMMEDIATELY_/.test(e.type)) damage += landed * hits * stat('ST_ATK') * 0.8
      else if (e.type === 'BT_ACTION_GAUGE')
        healed -= landed * hits * v * (BLOWS / foes) * ALLY.hp * 0.7
      else if (/STUN|FREEZE|STONE|AGGRO|SILENCE/.test(e.type)) {
        // a boss does not mind most of these
        const stops = /AGGRO|SILENCE/.test(e.type) ? 0.3 : 1
        const turns = e.turnDuration ?? 1
        healed += landed * hits * stops * turns * (BLOWS / foes) * ALLY.hp * (boss ? 0.15 : 0.8)
      } else if (e.type === 'BT_WG_REVERSE_HEAL') help += landed * plain * 0.04 * (e.value ?? 0)
      else if (/REMOVE_BUFF|STEAL_BUFF|SEALED|EXTEND_DEBUFF/.test(e.type))
        help += landed * plain * 0.12
      if ((e.turnDuration ?? 0) > 0) enemy = push(enemy, e, landed * (all || boss ? 1 : 0.4))
      return 0
    }
    if (!at.me && !at.allies) return 0
    if (e.type === 'BT_GROUP') {
      const g = groups[String(e.value)]
      const total = g?.rates?.reduce((a, b) => a + b, 0) ?? 0
      return (g?.buffIds ?? []).reduce((turns, id, i) => {
        const inner = buffs[id]?.at(-1)
        const share = total ? (g!.rates![i] ?? 0) / total : 1
        return inner && inner.type !== 'BT_GROUP' ? turns + happen(inner, p * share, all) : turns
      }, 0)
    }
    if (/^BT_RUN_/.test(e.type)) return follow(e, Math.min(1, p))
    if (/^BT_HEAL_BASED/.test(e.type)) {
      const of = e.type === 'BT_HEAL_BASED_CASTER' ? stat(e.stat ?? 'ST_ATK') : ALLY.hp
      const whom = at.me + at.allies
      // not everyone is hurt when all are healed
      healed += p * v * of * (whom > 1 ? whom * 0.6 : whom)
    } else if (/^BT_SHIELD_BASED/.test(e.type)) {
      const of = e.type === 'BT_SHIELD_BASED_CASTER' ? stat(e.stat ?? 'ST_ATK') : ALLY.hp
      const whom = at.me + at.allies
      healed += p * v * of * (whom > 1 ? whom * 0.5 : whom)
    } else if (/INVINCIBLE|UNDEAD|REVIVAL|RESURRECTION/.test(e.type))
      healed += p * ALLY.hp * 0.35 * Math.min(2.5, at.me + at.allies)
    else if (
      e.type === 'BT_REMOVE_DEBUFF' ||
      e.type === 'BT_IMMUNE' ||
      (e.type === 'BT_EXTEND_DEBUFF' && v < 0)
    )
      healed += p * ALLY.hp * 0.08 * (at.me + at.allies)
    else if (e.type === 'BT_ACTION_GAUGE') {
      help += p * v * at.dealers * allyTurn() * 0.8
      if (at.me) return p * v * at.me
    } else if (
      e.type === 'BT_COOL_CHARGE' ||
      e.type === 'BT_COOL2_CHARGE' ||
      e.type === 'BT_COOL3_CHARGE'
    ) {
      help += p * (e.value ?? 0) * at.dealers * plain * 0.15
      if (at.me && e.type !== 'BT_COOL3_CHARGE') cool.SKT_SECOND -= p * (e.value ?? 0)
      if (at.me && e.type !== 'BT_COOL2_CHARGE') cool.SKT_ULTIMATE -= p * (e.value ?? 0)
    } else if (e.type === 'BT_AP_CHARGE') {
      if (at.me) ap += p * (e.value ?? 0)
      help += p * (e.value ?? 0) * at.dealers * plain * 0.004
    } else if (e.type === 'BT_CP_CHARGE') help += p * (e.value ?? 0) * plain * 0.004
    else if (e.type === 'BT_RESOURCE_CHARGE') resource += p * (e.value ?? 0)
    else if (e.type === 'BT_EXTEND_BUFF') {
      const longer = (x: Active): Active => ({ ...x, left: x.left + p * (e.value ?? 0) })
      if (at.me) own = own.map(longer)
      if (at.allies) team = team.map(longer)
    }
    if ((e.turnDuration ?? 0) > 0 || (e.turnDuration === -1 && e.createType !== 'PASSIVE')) {
      // what comes at the end of a turn is still there in the next
      if (at.me) own = push(own, e, p * Math.min(1, at.me), e.createType === 'SKILL_START' ? 0 : 1)
      if (at.dealers) team = push(team, e, p * Math.min(1, at.dealers / DEALERS))
    }
    return 0
  }
  /** Uses a skill: its damage and all that comes with it. Gives back the turns won. */
  const cast = (type: string, times: number, extra = false): number => {
    const s = of(type)
    if (!s) return 0
    const l = top(s)
    const all =
      s.rangeType === 'ALL' || kit.some((e) => e.type === 'BT_SKILL_RANGE_ALL' && calls(e, type))
    let won = 0
    for (const e of kit)
      if (e.createType === 'SKILL_START' && calls(e, type) && (e.turnDuration ?? 0) !== -1)
        won += happen(e, times, all)
    damage += times * hit(type, l.damageFactor, all, s.rangeType === 'DOUBLE')
    for (const e of kit) {
      if (!calls(e, type)) continue
      if (/^(SKILL_FINISH|SKILL_FINISH_IMMEDIATELY|DAMAGE)$/.test(e.createType))
        won += happen(e, times, all)
      if (e.createType !== 'PASSIVE') continue
      const p = times * holds(e) * Math.min(1, e.createRate / 1000)
      if (e.type === 'BT_RESOURCE_CHARGE') resource += p * (e.value ?? 0)
      if (extra) continue
      if (e.type === 'BT_ADDITIVE_TURN') won += p * ((e.value ?? 1000) / 1000)
      // one or two of the others attack too
      else if (e.type === 'BT_CALL_BACKUP') help += p * allyTurn() * 0.7
      else if (e.type === 'BT_CALL_BACKUP_2') help += p * allyTurn() * 1.4
      else if (e.type === 'BT_ADDITIVE_ATTACK_ON_EVENT' || e.type === 'BT_EXTRA_ATTACK_ON_TURN_END')
        damage += p * hit(type, l.damageFactor, all) * 0.6
      else if (/^BT_RUN_(PASSIVE|ACTIVE)_SKILL_ON_TURN_END(_LOWEST_HP)?$/.test(e.type))
        won += follow(e, p * ((e.value ?? 1000) / 1000))
    }
    return won
  }
  /** A skill that comes after something, if it is ready. */
  const follow = (e: Effect, p: number): number => {
    const type = e.targetSkillType ?? 'SKT_SECOND'
    if (p <= 0) return 0
    if (type === 'SKT_SECOND' || type === 'SKT_ULTIMATE') {
      if (cool[type] > 0) return 0
      cool[type] = Math.max(1, top(of(type)!).cool) * Math.min(1, p)
    }
    return cast(type, Math.min(1, p), true)
  }

  for (const e of kit) if (/^ON_SPAWN/.test(e.createType)) happen(e, 1, false)
  const needs = kit.find((e) => e.type === 'BT_RESOURCE_USE_SKILL')?.value ?? 0
  let tough = 0
  let beats = 0
  let chain = 0
  for (let turn = 0; turn < 60 && clock < BEATS; turn++) {
    now = passive('SKT_ALL')
    let won = 0
    for (const e of kit)
      if (/^ON_TURN$/.test(e.createType)) {
        const wait = waits[e.type + e.stat] ?? 0
        if (e.cool && wait > turn) continue
        if (e.cool) waits[e.type + e.stat] = turn + e.cool
        won += happen(e, 1, false)
      }
    const ready = (type: string): boolean =>
      of(type)?.subType === 'ACTIVE' &&
      cool[type] <= 0 &&
      (type !== 'SKT_ULTIMATE' || resource >= needs)
    const type = ready('SKT_ULTIMATE')
      ? 'SKT_ULTIMATE'
      : ready('SKT_SECOND')
        ? 'SKT_SECOND'
        : 'SKT_FIRST'
    const cost = of(type)?.burstAP?.[o.burst]
    const burst = cost !== undefined && ap >= cost && of(BURSTS[o.burst]) !== undefined
    if (burst) ap -= cost
    if (type === 'SKT_ULTIMATE') resource = Math.max(0, resource - needs)
    const s = of(type)
    won += cast(burst ? BURSTS[o.burst] : type, 1)
    if (type !== 'SKT_FIRST' && s) cool[type] = Math.max(cool[type], 0) + top(s).cool
    ap += 20

    // the time to the next turn, in which the others and the enemies have theirs
    const step = Math.max(0.12, (1 - Math.min(0.9, won)) * (150 / stat('ST_SPEED')))
    clock += step
    beats += step
    for (const e of kit) {
      const often = step * (/DAMAGED/.test(e.conditionType ?? '') ? ENEMY.hits : 0.8)
      if (/^(ON_TURN_END_(DEFENDER|ATTACKER)|ON_TURN_CHANGE|SKILL_FINISH_OTHER)/.test(e.createType))
        happen(e, Math.min(1, often), false)
      if (/^BT_RUN_.*(DEFENDER|TEAM)/.test(e.type))
        follow(e, Math.min(1, often * (/DAMAGED/.test(e.conditionType ?? '') ? 1 : holds(e))))
    }
    // a hero that strikes back
    damage +=
      step *
      ENEMY.hits *
      Math.min(1, stat('ST_COUNTER_RATE') / 1000) *
      hit('SKT_FIRST', top(of('SKT_FIRST')!).damageFactor, false)
    chain += step
    if (chain >= 4) {
      chain -= 4
      for (const e of kit)
        if (/^CHAIN_/.test(e.createType))
          happen(e, /STRIKER_START|STARTER/.test(e.createType) ? 0.3 : 0.6, true)
      damage += hit(
        'SKT_STRIKE_GROUND',
        top(of('SKT_STRIKE_GROUND') ?? of('SKT_FIRST')!).damageFactor,
        true
      )
    }
    now = passive('SKT_ALL')
    help += step * DEALERS * (allyTurn() * fast() - plain)
    // what the enemies do less
    const foeAtk = 1 + Math.max(-0.9, summed(onFoes(), 'ST_ATK', true) / 1000)
    // what they deal more or less, and how often it is their turn
    const less = onFoes().reduce(
      (a, { e, p }) => (e.type === 'BT_DMG' ? a + ((e.value ?? 0) / 1000) * p : a),
      summed(onFoes(), 'ST_PIERCE_POWER_RATE', false) / 2000
    )
    const pace = Math.max(0.4, 1 + summed(onFoes(), 'ST_SPEED', true) / 1000)
    const foeCrit = summed(enemy, 'ST_CRITICAL_RATE', false) / 1000
    const guarded = [...now.filter((x) => reach(x.e.targetType).allies > 0), ...team]
    const teamDef =
      mitigation(1500 * (1 + summed(guarded, 'ST_DEF', true) / 1000)) / mitigation(1500)
    const cut =
      1 -
      Math.min(
        0.7,
        guarded.reduce(
          (a, { e, p }) => (e.type === 'BT_DMG_REDUCE' ? a + ((e.value ?? 0) / 1000) * p : a),
          summed(guarded, 'ST_DMG_REDUCE_RATE', false) / 1000
        )
      )
    healed +=
      step *
      BLOWS *
      ALLY.hp *
      (1 -
        Math.min(1, foeAtk * pace * Math.max(0.3, 1 + less) * (1 + Math.min(0, foeCrit) * 0.3)) *
          teamDef *
          cut)
    const self = [...now, ...own].reduce(
      (a, { e, p }) => {
        if (!reach(e.targetType).me) return a
        const v = ((e.value ?? 0) / 1000) * p
        if (e.type === 'BT_DMG_REDUCE') return a * (1 - Math.min(0.7, Math.max(0, v)))
        if (e.type === 'BT_DMG_REDUCE_FINAL') return a * (1 - Math.min(0.7, v))
        if (/INVINCIBLE|UNDEAD/.test(e.type)) return a * (1 - 0.5 * p)
        if (/REVIVAL|LIMIT_DMG/.test(e.type)) return a * (1 - 0.3 * p)
        return a
      },
      1 - Math.min(0.7, Math.max(0, stat('ST_DMG_REDUCE_RATE') / 1000))
    )
    tough += step * (stat('ST_HP') / (mitigation(stat('ST_DEF')) * self * foeAtk))
    const later = (list: Active[], time: number): Active[] =>
      list.map((x) => ({ ...x, left: x.left - time })).filter((x) => x.left > 0.001)
    // its own effects count its turns, those of the others theirs
    own = later(own, 1)
    team = later(team, step)
    enemy = later(enemy, step)
    cool.SKT_SECOND -= 1
    cool.SKT_ULTIMATE -= 1
  }
  return {
    damage: Math.log(Math.max(1, (damage + help) / beats)),
    tough: Math.log(Math.max(1, tough / beats)),
    shelter: Math.log1p(Math.max(0, healed / beats) / (BLOWS * ALLY.hp))
  }
}

const WEIGHTS: Record<string, [keyof Parts, number][]> = {
  DPS: [
    ['damage', 0.85],
    ['tough', 0.05],
    ['shelter', 0.1]
  ],
  Support: [
    ['damage', 0.7],
    ['tough', 0.05],
    ['shelter', 0.25]
  ],
  Defender: [
    ['damage', 0.4],
    ['tough', 0.25],
    ['shelter', 0.35]
  ],
  Healer: [
    ['damage', 0.4],
    ['tough', 0.1],
    ['shelter', 0.5]
  ]
}

/** What the game does in a way of its own for one hero: only a part of it can be counted. */
const SPECIAL =
  /^BT_(\d|SECOND_TRIGGER|STACK_CHANGE|GROUP_CASTER|CASTER_COPY|REDISTRIBUTE|GOLDEN|UNIQUE|DEATH$)/

const meanOf = (list: number[]): number =>
  list.reduce((a, b) => a + b, 0) / Math.max(1, list.length)

export function rankOp([heroText, buffText, gearText, slugText, nameText]: string[]): Scored[] {
  const { characters, skills } = JSON.parse(heroText) as {
    characters: Record<string, Hero>
    skills: Record<string, Skill>
  }
  const effects = JSON.parse(buffText) as Buffs
  const { pieces, optionGroups } = JSON.parse(gearText) as {
    pieces: Record<
      string,
      { subType: string; characterLimit?: string; uniqueOptionGroups: string[] }
    >
    optionGroups: Record<string, { buffId?: string }[]>
  }
  const slugs = JSON.parse(slugText) as Record<string, string>
  const names = JSON.parse(nameText) as Record<
    string,
    Omit<Card, 'name' | 'nickname'> & Record<'name' | 'nickname', { en: string }>
  >
  const exclusive = new Map<string, string[]>()
  for (const p of Object.values(pieces))
    if (p.subType === 'ITS_EQUIP_EXCLUSIVE' && p.characterLimit)
      exclusive.set(
        p.characterLimit,
        p.uniqueOptionGroups.flatMap((g) =>
          (optionGroups[g] ?? []).flatMap((x) =>
            x.buffId ? [`BID_CEQUIP_${p.characterLimit}`, x.buffId] : []
          )
        )
      )
  const all = Object.entries(slugs).flatMap(([slug, number]) => {
    const hero = characters[number]
    const mode = MODES[hero?.subClass]
    if (!mode) return []
    const ways = (['atk', 'def', 'hp'] as const).flatMap((gear) =>
      [0, 1, 2].map((burst): Parts => {
        const [one, four] = ([1, 4] as const).map((foes) =>
          play(hero, skills, exclusive.get(number) ?? [], effects, { gear, foes, burst })
        )
        return {
          damage: one.damage * 0.6 + four.damage * 0.4,
          tough: one.tough * 0.6 + four.tough * 0.4,
          shelter: one.shelter * 0.6 + four.shelter * 0.4
        }
      })
    )
    const odd = hero.skills
      .flatMap((s) => skills[s.id]?.levels.at(-1)?.buffIds ?? [])
      .some((id) => SPECIAL.test(effects.buffs[id]?.at(-1)?.type ?? ''))
    const card = names[number]
    const name = card
      ? heroName({ ...card, name: card.name.en, nickname: card.nickname.en, tags: card.tags ?? [] })
      : slug
    return [{ slug, name, mode, ways, odd }]
  })
  return Object.entries(WEIGHTS).flatMap(([mode, weights]) => {
    const group = all.filter((a) => a.mode === mode)
    const scale = new Map(
      weights.map(([p]) => {
        const best = group.map((a) => Math.max(...a.ways.map((w) => w[p])))
        const mean = meanOf(best)
        return [p, [mean, Math.sqrt(meanOf(best.map((b) => (b - mean) ** 2))) || 1]] as const
      })
    )
    const score = (w: Parts): number =>
      weights.reduce((sum, [p, weight]) => {
        const [mean, wide] = scale.get(p)!
        return sum + (weight * (w[p] - mean)) / wide
      }, 0)
    return group.map((a): Scored => ({
      id: a.slug,
      name: a.name,
      mode,
      score: Math.max(...a.ways.map(score)),
      ...(a.odd ? { doubt: 'It has rules of its own that are counted only in part.' } : {})
    }))
  })
}
