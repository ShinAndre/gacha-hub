import { parseAkCharacters } from '../ak/parse-characters'
import type { Scored } from './calculated'

interface Pair {
  key: string
  value: number
}
interface Attributes {
  maxHp: number
  atk: number
  def: number
  magicResistance: number
  blockCnt: number
  attackSpeed: number
  baseAttackTime: number
  respawnTime: number
}
interface Candidate {
  description?: string | null
  upgradeDescription?: string | null
  talentIndex?: number
  requiredPotentialRank?: number
  blackboard?: Pair[] | null
}
interface Operator {
  name: string
  description: string | null
  profession: string
  subProfessionId: string
  trait: { candidates: Candidate[] } | null
  phases: { attributesKeyFrames: { data: Attributes }[] }[]
  favorKeyFrames: { data: Attributes }[] | null
  talents: { candidates: Candidate[] | null }[] | null
  skills: { skillId: string | null; overrideTokenKey: string | null }[]
  displayTokenDict?: Record<string, boolean> | null
}
interface Level {
  description: string | null
  skillType: string
  durationType: string
  duration: number
  spData: { spType: string | number; spCost: number; initSp: number }
  blackboard: Pair[]
}
interface Module {
  phases: {
    attributeBlackboard: Pair[]
    parts: {
      overrideTraitDataBundle: { candidates: Candidate[] | null }
      addOrOverrideTalentDataBundle: { candidates: Candidate[] | null }
    }[]
  }[]
}

/** The classes, as the game calls them in its text. */
const MODES: Record<string, string> = {
  PIONEER: 'Vanguard',
  WARRIOR: 'Guard',
  TANK: 'Defender',
  SNIPER: 'Sniper',
  CASTER: 'Caster',
  MEDIC: 'Medic',
  SUPPORT: 'Supporter',
  SPECIAL: 'Specialist'
}
type Part = 'damage' | 'tough' | 'heal' | 'help' | 'dp'
type Parts = Record<Part, number>
/** What each class is there for. */
const WEIGHTS: Record<string, Partial<Parts>> = {
  PIONEER: { dp: 0.5, damage: 0.25, tough: 0.1, help: 0.15 },
  WARRIOR: { damage: 0.75, tough: 0.18, help: 0.07 },
  TANK: { tough: 0.5, damage: 0.2, heal: 0.1, help: 0.2 },
  SNIPER: { damage: 0.85, help: 0.15 },
  CASTER: { damage: 0.85, help: 0.15 },
  MEDIC: { heal: 0.75, help: 0.25 },
  SUPPORT: { help: 0.6, damage: 0.3, heal: 0.1 },
  SPECIAL: { damage: 0.45, help: 0.45, tough: 0.1 }
}
/** Enemies of the later stages: DEF and RES. */
const ENEMIES: [def: number, res: number][] = [
  [200, 0],
  [600, 20],
  [1100, 50]
]
/** A strong wave lasts about as long. */
const WINDOW = 20
const CROWD = 3
/** Enemies hit at once by the attacks of a branch. */
const REACH: Record<string, number> = {
  splashcaster: 2.5,
  aoesniper: 2.5,
  bombarder: 3,
  blastcaster: 3,
  chain: 2.6,
  reaperrange: 3,
  reaper: 3,
  stalker: 3,
  fortress: 2.5,
  hammer: 1.5,
  phalanx: 3,
  ringhealer: 3,
  chainhealer: 2.3
}
const BLOCKED = new Set(['centurion', 'crusher', 'pusher'])
/** Those that do not attack while the skill is not active. */
const IDLE = new Set(['librator', 'phalanx', 'bard'])
/** Those the others cannot heal. */
const ALONE = new Set(['unyield', 'reaper', 'musha'])
/** A stage lasts a few minutes: what can be used a few times is not there for all of it. */
const STAGE = 180

const plain = (s?: string | null): string => (s ?? '').replace(/<[^>]*>/g, '')
const lastOf = (key: string): string => key.split(/[.@]/).at(-1)!
/** An empty list is written as {} in some places. */
const listOf = <T>(list: T[] | null | undefined): T[] => (Array.isArray(list) ? list : [])

/** The numbers of a sentence by the end of their name; of two alike the first one counts. */
function table(pairs: Pair[] | null | undefined): Map<string, number> {
  const out = new Map<string, number>()
  for (const { key, value } of listOf(pairs)) if (!out.has(lastOf(key))) out.set(lastOf(key), value)
  return out
}

interface Sentence {
  text: string
  numbers: Map<string, number>
}
const NUMBERS: Record<string, number> = { twice: 2, two: 2, three: 3, four: 4, five: 5 }
/** "attacks hit 3 times in a row", when it is not among the numbers. */
export function timesIn(text: string): number {
  // how often it can be used or adds up is something else
  const hits = text.replace(/(used|up to|stacks?|activated)[^.;,(]*( times|twice)/gi, '')
  const said = /(\d+|two|three|four|five) times(?: in a row)?\b|\b(twice)\b/i.exec(hits)
  const word = said?.[1] ?? said?.[2]
  if (!word || /\{/.test(said![0])) return 1
  return Math.min(8, NUMBERS[word.toLowerCase()] ?? Number(word))
}

const SCALE_AFTER = /^\s*(?:of )?(?:the )?(?:[\w'. -]+'s? )?ATK\b|^\s*(?:ATK )?damage\b/i
const SCALE_BEFORE = /ATK (?:of (?:the )?next attack )?(?:is )?(?:increase[sd]? )?to\s*$/i

/** A blow the sentence of a skill describes: "deals {x:0%} ATK as Arts damage every second". */
export interface Blow {
  scale: number
  kind?: Kind
  /** each attack, beside each attack, once, or every so many seconds */
  how: 'attack' | 'extra' | 'once' | 'steady'
  every: number
  times: number
}
export function blowsOf(description: string, pairs: Pair[]): Blow[] {
  const value = new Map(pairs.map((p) => [p.key.toLowerCase(), p.value]))
  const text = plain(description)
  const out: Blow[] = []
  for (const m of text.matchAll(/\{-?([^}:]+)(?::[^}]*)?\}/g)) {
    const scale = value.get(m[1].toLowerCase()) ?? 0
    const after = text.slice(m.index + m[0].length)
    const before = text.slice(0, m.index)
    if (scale < 0.05 || scale > 60) continue
    if (!SCALE_AFTER.test(after) && !SCALE_BEFORE.test(before)) continue
    // its own part of the sentence
    const start = Math.max(
      before.lastIndexOf('. '),
      before.lastIndexOf('\n'),
      before.lastIndexOf(';')
    )
    const stop = after.search(/[;\n]|\. /)
    const left = before.slice(start + 1)
    const right = stop < 0 ? after : after.slice(0, stop)
    const near = `${left}#${right.replace(/(used|up to|stacks?)[^.;,(]*( times|twice)/gi, '')}`
    const heals = /(heal|restor|recover)\w*[^#]*#/i.test(near) && !/^[^,]*damage/i.test(right)
    const said = /#[^,]*?(true|arts|physical) damage/i.exec(near)?.[1]?.toLowerCase()
    const kind = heals ? 'heal' : (said as Kind | undefined)
    const count =
      /\{-?([^}:]+)(?::[^}]*)?\} times|\b(\d+|two|three|four|five) times|\b(twice)\b|(?:for|hits?) (two) shots/i.exec(
        near
      )
    const word = count?.[2] ?? count?.[3] ?? count?.[4]
    const times = count?.[1]
      ? (value.get(count[1].toLowerCase()) ?? 1)
      : word
        ? (NUMBERS[word.toLowerCase()] ?? Number(word))
        : 1
    const each = /every \{-?([^}:]+)(?::[^}]*)?\} ?s|(?:every|per|each) (second)/i.exec(right)
    const how: Blow['how'] = each
      ? 'steady'
      : /additional|extra|also deal/i.test(left)
        ? 'extra'
        : /immediately|upon |after deployment|when (the )?skill (ends|expires)|expires/i.test(left)
          ? 'once'
          : 'attack'
    out.push({
      scale,
      ...(kind && { kind }),
      how,
      every: each?.[1] ? (value.get(each[1].toLowerCase()) ?? 1) : 1,
      times: Math.max(1, Math.min(20, times))
    })
  }
  return out
}

/** "ATK +{x:0%}" under any name, with the times it adds up. */
export function atkUp(description: string, pairs: Pair[]): number {
  const value = new Map(pairs.map((p) => [p.key.toLowerCase(), p.value]))
  let total = 0
  for (const m of plain(description).matchAll(
    /ATK \+\{([^}:]+)(?::[^}]*)?\}(?: \(stacks up to (\d+) times\))?/gi
  )) {
    const v = value.get(m[1].toLowerCase()) ?? 0
    if (v > 0 && v < 10) total += v * (m[2] ? Number(m[2]) * 0.6 : 1)
  }
  return total
}

/** How often what a talent says is true. */
export function partOf(text: string): number {
  const rest = text.replace(
    /when(?:ever)? (?:this unit |[\w' é]+ )?(?:is |are )?(?:deployed|in the squad)|while [\w' é]+ is deployed/gi,
    ''
  )
  return /\b(when|if|after|until|upon|below|above|first time|chance|random|on skill activation)\b/i.test(
    rest
  )
    ? 0.5
    : 1
}
/** Who the bonus is for: a part of the team, or 0 when it is only for the operator. */
export function alliesOf(text: string): number {
  if (/operators? in front|one with the highest|an ally operator/i.test(text)) return 0.3
  if (!/\ball(ied)?\b|\ballies\b|\bally\b|other .*[Oo]perators/i.test(text)) return 0
  if (/random|an ally|a nearby/i.test(text)) return 0.3
  if (/\[[A-Z][^\]]+\]/.test(text)) return 0.4
  if (/'[A-Z][^']+' (Operators|units)|<\$cc/.test(text)) return 0.2
  return 1
}

interface Body {
  hp: number
  atk: number
  def: number
  res: number
  block: number
  speed: number
  interval: number
  respawn: number
  /** a multiplier of the damage of each attack */
  scale: number
  pierce: number
  pierceFlat: number
  resPierce: number
  dodge: number
  guard: number
  regen: number
  sp: number
}

function bodyOf(o: Operator, module: Module | null, talents: Sentence[]): Body {
  const base = o.phases.at(-1)!.attributesKeyFrames.at(-1)!.data
  const trust = o.favorKeyFrames?.at(-1)?.data
  const more = table(module?.phases.at(-1)?.attributeBlackboard)
  const b: Body = {
    hp: base.maxHp + (trust?.maxHp ?? 0) + (more.get('max_hp') ?? 0),
    atk: base.atk + (trust?.atk ?? 0) + (more.get('atk') ?? 0),
    def: base.def + (trust?.def ?? 0) + (more.get('def') ?? 0),
    res: base.magicResistance + (trust?.magicResistance ?? 0) + (more.get('magic_resistance') ?? 0),
    block: base.blockCnt + (more.get('block_cnt') ?? 0),
    speed: base.attackSpeed + (more.get('attack_speed') ?? 0),
    interval: base.baseAttackTime,
    respawn: base.respawnTime + (more.get('respawn_time') ?? 0),
    scale: 1,
    pierce: 0,
    pierceFlat: 0,
    resPierce: 0,
    dodge: 0,
    guard: 0,
    regen: 0,
    sp: 0
  }
  let atk = 0
  let hp = 0
  let def = 0
  for (const { text, numbers } of talents) {
    // what only others get is counted as help
    if (/^(all |allied )?(other )?(allies|allied|\[)/i.test(text)) continue
    if (/enem/i.test(text) && [...numbers.values()].every((v) => v <= 0)) continue
    const part = partOf(text)
    const stack = numbers.get('max_stack_cnt') ?? numbers.get('max_cnt') ?? 1
    const many = stack > 1 && stack <= 20 && /stack|up to/i.test(text) ? stack * 0.7 : 1
    const n = (key: string): number => numbers.get(key) ?? 0
    const share = (key: string): number => (n(key) > 0 && n(key) < 3 ? n(key) * part * many : 0)
    atk += Math.min(1.5, share('atk'))
    hp += Math.min(1.5, share('max_hp'))
    def += Math.min(1.5, share('def'))
    if (n('def') >= 10) b.def += n('def') * part
    if (n('magic_resistance') > 0) b.res += n('magic_resistance') * part
    if (n('attack_speed') > 0) b.speed += Math.min(100, n('attack_speed') * part * many)
    if (n('atk_scale') > 0) {
      const chance = numbers.get('prob') ?? part
      if (n('atk_scale') > 1) b.scale *= 1 + (n('atk_scale') - 1) * Math.min(1, chance)
      else if (/additional|extra|also deal/i.test(text)) b.scale *= 1 + n('atk_scale') * chance
    }
    if (n('damage_scale') > 1 && !/enem[^.]*take/i.test(text))
      b.scale *= 1 + (n('damage_scale') - 1) * part
    if (n('def_penetrate') > 0) b.pierce += n('def_penetrate') * part
    if (n('def_penetrate_fixed') > 0) b.pierceFlat += n('def_penetrate_fixed') * part
    if (n('magic_resist_penetrate_fixed') > 0)
      b.resPierce += n('magic_resist_penetrate_fixed') * part
    if (/dodge/i.test(text)) b.dodge = Math.max(b.dodge, n('prob') * part)
    if (n('damage_resistance') > 0) b.guard = Math.max(b.guard, n('damage_resistance') * part)
    if (n('hp_recovery_per_sec_by_max_hp_ratio') > 0)
      b.regen += n('hp_recovery_per_sec_by_max_hp_ratio') * part
    if (n('sp_recovery_per_sec') > 0) b.sp += n('sp_recovery_per_sec') * part
  }
  b.atk *= 1 + atk
  b.hp *= 1 + hp
  b.def *= 1 + def
  return b
}

type Kind = 'physical' | 'arts' | 'true' | 'heal'
const kindIn = (text: string, or: Kind): Kind =>
  /true damage/i.test(text)
    ? 'true'
    : /arts damage/i.test(text)
      ? 'arts'
      : /physical damage/i.test(text)
        ? 'physical'
        : or

/** Damage of one hit, the middle of those to the different enemies. */
export function hitOn(
  power: number,
  kind: Kind,
  b: { pierce: number; pierceFlat: number; resPierce: number },
  weaker: { def: number; defFlat: number; res: number; more: number }
): number {
  if (kind === 'heal') return power
  let logs = 0
  for (const [def, res] of ENEMIES) {
    const d = Math.max(0, def * (1 - weaker.def) - weaker.defFlat) * (1 - Math.min(1, b.pierce))
    const r = Math.max(0, res * (1 - weaker.res) - b.resPierce)
    const dealt =
      kind === 'true'
        ? power
        : kind === 'arts'
          ? power * (1 - r / 100)
          : power - Math.max(0, d - b.pierceFlat)
    logs += Math.log(Math.max(power * 0.05, dealt) * weaker.more)
  }
  return Math.exp(logs / ENEMIES.length)
}

/** Seconds of a skill and until it can be used again, and when it is first ready. */
interface Rhythm {
  lasts: number
  waits: number
  /** always there once it begins */
  forever: boolean
  once: boolean
  /** times it can be used at all */
  uses?: number
}
function rhythmOf(level: Level, text: string, b: Body, interval: number): Rhythm {
  const n = table(level.blackboard)
  const { spType, spCost } = level.spData
  const attacks = spType === 'INCREASE_WHEN_ATTACK' || spType === 2
  const hurt = spType === 'INCREASE_WHEN_TAKEN_DAMAGE' || spType === 4
  const each = attacks ? 1 / interval : hurt ? 0.6 : 1 + b.sp
  const uses = /only be used|used up to/i.test(text) ? n.get('skill_max_trigger_time') : undefined
  const forever = /unlimited duration|can switch between|permanently/i.test(text)
  const ammo = level.durationType === 'AMMO'
  let lasts = ammo ? (n.get('trigger_time') ?? n.get('cnt') ?? 8) * interval : level.duration
  // skills of those who are deployed again and again: they begin on their own
  if (spCost === 0 && !forever) {
    if (lasts <= 0) lasts = n.get('duration') ?? 0
    return { lasts: Math.max(0, lasts), waits: Math.max(10, b.respawn), forever, once: lasts <= 0 }
  }
  if (forever) return { lasts: Infinity, waits: spCost / each, forever, once: false }
  // "for {duration} seconds": what it leaves behind lasts, not the skill
  if (
    lasts <= 0 &&
    /for \{(duration|projectile_delay_time)\} ?s/i.test(text) &&
    !/next (attack|heal)/i.test(text)
  )
    lasts = n.get('duration') ?? n.get('projectile_delay_time') ?? 0
  if (lasts <= 0) return { lasts: 0, waits: spCost / each, forever, once: true, uses }
  return { lasts, waits: spCost / each, forever, once: false, uses }
}
/** Part of the time a skill is active. */
const uptimeOf = (r: Rhythm): number =>
  Math.min(r.uses ? (r.uses * Math.max(1, r.lasts)) / STAGE : 1, activeOf(r))
const activeOf = (r: Rhythm): number =>
  r.forever ? 0.85 : r.lasts / Math.max(1, r.lasts + r.waits)

/** Amount over the strong wave and over the whole stage, for what is dealt per second with and without the skill. */
function over(r: Rhythm, on: number, off: number, burst: number): number {
  const wave =
    r.once || r.lasts === 0
      ? (burst * Math.max(1, WINDOW / Math.max(1, r.waits)) + off * WINDOW) / WINDOW
      : (burst + on * Math.min(WINDOW, r.lasts) + off * Math.max(0, WINDOW - r.lasts)) / WINDOW
  const up = uptimeOf(r)
  const cycle = r.forever ? Infinity : r.lasts + r.waits
  const all =
    on * up + off * (1 - up) + (r.uses ? (burst * r.uses) / STAGE : burst / Math.max(1, cycle))
  return Math.sqrt(Math.max(1, wave) * Math.max(1, all))
}

/** One operator with one of its skills and modules. */
export function measure(
  o: Operator,
  level: Level | null,
  module: Module | null,
  summon: Attributes | null
): Parts {
  const bundle = listOf(module?.phases.at(-1)?.parts)
  const first = (list: Candidate[] | null | undefined): Candidate | undefined =>
    listOf(list)
      .filter((c) => !c.requiredPotentialRank)
      .at(-1) ?? listOf(list).at(-1)
  const talents = listOf(o.talents).flatMap((t) => first(t.candidates) ?? [])
  for (const p of bundle) {
    const c = first(p.addOrOverrideTalentDataBundle.candidates)
    if (!c) continue
    if (c.talentIndex !== undefined && c.talentIndex >= 0 && talents[c.talentIndex])
      talents[c.talentIndex] = c
    else talents.push(c)
  }
  const said = talents.map((c) => ({
    text: plain(c.upgradeDescription || c.description),
    numbers: table(c.blackboard)
  }))
  const sub = o.subProfessionId
  const b = bodyOf(o, module, said)
  const traitText = plain(o.description)
  const trait = table(first(o.trait?.candidates)?.blackboard)
  for (const p of bundle)
    for (const [k, v] of table(first(p.overrideTraitDataBundle.candidates)?.blackboard))
      trait.set(k, v)
  const healer = o.profession === 'MEDIC' && sub !== 'incantationmedic'
  const normal: Kind = healer ? 'heal' : kindIn(traitText, 'physical')

  // the branch
  let branch = 1
  const traitScale = trait.get('atk_scale') ?? 1
  if (sub === 'funnel') branch = trait.get('max_atk_scale') ?? 1.1
  else if (sub === 'sword') branch = 2
  else if (sub === 'bombarder') branch = 1 + (trait.get('append_atk_scale') ?? 0.5)
  else if (traitScale > 1) branch = 1 + (traitScale - 1) * 0.7
  const reach = REACH[sub] ?? (BLOCKED.has(sub) ? b.block : 1)

  const text = plain(level?.description).replace(/\{([^}:]+)(:[^}]*)?\}/g, '{$1}')
  const n = table(level?.blackboard)
  const get = (key: string): number => n.get(key) ?? 0
  const slow = (100 / b.speed) * b.interval

  // attacks while the skill is active
  // seconds more or less or, above 0 in a sentence that says less, a part of what it was
  const change = get('base_attack_time')
  const shorter =
    change > 0 && /interval[^.,;]*(reduc|decreas)|(reduc|decreas)[^.,;]*interval/i.test(text)
  const upInterval = Math.max(0.1, shorter ? b.interval * change : b.interval + change)
  const stacks = /each attack grants/i.test(text) ? (get('max_stack_cnt') || 1) * 0.7 : 1
  const upSpeed = Math.min(600, b.speed + Math.max(-80, get('attack_speed') * stacks))
  const fast = (upInterval * 100) / upSpeed
  const rhythm: Rhythm = level
    ? rhythmOf(level, text, b, fast)
    : { lasts: 0, waits: 30, forever: false, once: true }
  const own = !/^(all|other) all/i.test(text)
  const pairs = listOf(level?.blackboard)
  const blows = blowsOf(level?.description ?? '', pairs)
  // their ATK grows while they wait for the skill
  const waited = sub === 'librator' ? (trait.get('atk') ?? 2) * (get('trait_up') || 1) : 0
  const upAtk = b.atk * (1 + waited + (own ? atkUp(level?.description ?? '', pairs) : 0))
  const silent = sub !== 'funnel' && /stops? attacking|does not attack/i.test(text)
  const kind: Kind = healer ? 'heal' : kindIn(text, normal)
  const block = b.block + Math.max(0, get('block_cnt'))
  const reachUp = /all blocked enemies/i.test(text)
    ? Math.max(reach, block)
    : /all (?:other )?enemies|all targets|surrounding|nearby enemies/i.test(text)
      ? Math.max(reach, 3)
      : Math.max(reach, get('max_target'))
  const weaker = {
    def: get('def') < 0 && get('def') >= -1 && /enem|target/i.test(text) ? -get('def') : 0,
    defFlat: get('def') < -1 ? -get('def') : 0,
    res:
      get('magic_resistance') < 0
        ? Math.min(
            1,
            get('magic_resistance') < -1 ? -get('magic_resistance') / 40 : -get('magic_resistance')
          )
        : 0,
    more:
      get('damage_scale') > 1 &&
      /(enem|target)[^.;]*(take|taken|receive|suffer|fragile)/i.test(text)
        ? get('damage_scale')
        : 1
  }
  const sharp = {
    pierce: b.pierce + Math.max(0, get('def_penetrate')),
    pierceFlat: b.pierceFlat + Math.max(0, get('def_penetrate_fixed')),
    resPierce: b.resPierce + Math.max(0, get('magic_resist_penetrate_fixed'))
  }
  const none = { def: 0, defFlat: 0, res: 0, more: 1 }
  // "attacks hit 3 times in a row", said apart from the damage
  const attackTimes =
    (blows.some((w) => w.times > 1) ? 1 : timesIn(text)) *
    (get('times') > 1 && blows.every((w) => w.times === 1) ? get('times') : 1) *
    // "is only 45% of ATK"
    (/is only \{/.test(text) && get('damage_scale') > 0 && get('damage_scale') < 1
      ? get('damage_scale')
      : 1) *
    // more drones
    (sub === 'funnel' ? (1 + Math.min(4, get('cnt'))) * (get('scale') > 1 ? get('scale') : 1) : 1)
  const chance =
    n.has('prob') && /chance/i.test(text) && !/dodge|talent/i.test(text) ? get('prob') : 1
  // a skill may make a talent work more often
  const sure = /talent[^.]*(rate|chance)[^.]*\{(talent@)?prob\}/i.test(text)
    ? bodyOf(
        o,
        module,
        said.map((t) =>
          t.numbers.has('prob') && t.numbers.has('atk_scale')
            ? { ...t, numbers: new Map([...t.numbers, ['prob', get('prob')]]) }
            : t
        )
      ).scale
    : b.scale
  const strikes = blows.filter((w) => healer === (w.kind === 'heal') || (healer && !w.kind))
  const of = (how: Blow['how']): Blow[] => strikes.filter((w) => w.how === how)
  const sum = (list: Blow[], one: (w: Blow) => number): number =>
    list.reduce((all, w) => all + one(w), 0)

  const amounts = (count: number): number => {
    const at = (r: number): number => Math.min(count, r)
    const offKind: Kind = healer ? 'heal' : normal
    const idle =
      IDLE.has(sub) ||
      /cannot use normal attack/i.test(text) ||
      (o.profession === 'SUPPORT' && sub === 'bard')
    const off = idle
      ? 0
      : (hitOn(b.atk * b.scale * branch, offKind, sharp, none) * at(reach)) / slow
    const blow = (w: Blow, r = reachUp): number =>
      hitOn(upAtk * sure * w.scale, w.kind ?? kind, sharp, weaker) * w.times * at(r)
    // strikes of one attack that are not all as strong
    const found = of('attack').sort((x, y) => y.scale - x.scale)
    const last = found.at(-1)
    const uneven = attackTimes > 1 && found.length > 1 && /strike/i.test(text)
    const attacks = uneven
      ? { ...found[0], scale: (found[0].scale + (attackTimes - 1) * last!.scale) / attackTimes }
      : found[0]
    const plainHit = (scale: number, k: Kind): number =>
      hitOn(upAtk * sure * branch * (1 + (scale - 1) * chance), k, sharp, weaker) * at(reachUp)
    let on = silent
      ? 0
      : (plainHit(attacks?.scale ?? 1, attacks?.kind ?? kind) *
          (attacks?.times ?? 1) *
          attackTimes +
          sum(of('extra'), blow)) /
        fast
    on += sum(of('steady'), (w) => blow(w) / Math.max(0.2, w.every))
    let burst = sum(of('once'), (w) => blow(w, Math.max(reachUp, 2)))
    if (rhythm.once) {
      burst += sum([...of('attack'), ...of('extra')], blow)
      // what goes on after a skill that is over at once
      burst += sum(of('steady'), blow) * Math.min(10, get('duration') || 3)
      if (burst > 0 && /next (attack|heal)/i.test(text)) burst -= off * slow
    }
    return over(rhythm, on, off, Math.max(0, burst))
  }
  let summoned = 0
  if (summon && !healer) {
    const up = /summon|drone|{?attack@atk/i.test(text) ? 1 + Math.max(0, get('atk')) : 1
    summoned =
      hitOn(summon.atk * up, kindIn(text, 'physical'), sharp, weaker) /
      ((summon.baseAttackTime || 1.5) * (100 / (summon.attackSpeed || 100)))
    // how many can be there together
    if (sub === 'summoner') summoned *= Math.max(1, Math.min(3, said[0]?.numbers.get('cnt') ?? 1))
  }
  const single = amounts(1) + (healer ? 0 : summoned)
  const crowd = amounts(CROWD) + (healer ? 0 : summoned)
  const dealt = 0.5 * Math.log(single) + 0.5 * Math.log(crowd)

  // healing by those who are no Medic
  const up = level ? uptimeOf(rhythm) : 0
  // "receive 17% more healing"
  const better = said.reduce((all, t) => {
    const v = t.numbers.get('heal_scale') ?? 1
    return v > 1 && v < 3 ? all * (1 + (v - 1) * partOf(t.text)) : all
  }, 1)
  let healing = healer ? Math.exp(dealt) * better : 0
  if (!healer) {
    const per = n.get('atk_to_hp_recovery_ratio')
    if (per) healing += upAtk * per * CROWD * up
    else if (n.has('heal_scale') || /restor(e|es|ing) .*(allies|ally|friendly)/i.test(text)) {
      const amount = upAtk * (n.get('heal_scale') ?? 1)
      const spread = /all /i.test(text) ? CROWD : 1
      healing += rhythm.once
        ? (amount * spread) / Math.max(1, rhythm.waits)
        : ((amount * spread) / Math.max(0.5, get('interval') || fast)) * up
    }
    if (sub === 'incantationmedic') healing += single * (trait.get('scale') ?? 0.5)
    if (sub === 'bard') healing += b.atk * 0.1 * CROWD
  }

  // what it can take
  const upDef = b.def * (1 + (get('def') > 0 && get('def') < 8 ? get('def') : 0))
  const endure = (def: number, hp: number, res: number, more: number): number => {
    const physical = Math.max(0.05, 1 - def / 2000)
    const arts = Math.max(0.05, 1 - res / 100)
    return (hp * (1 + more)) / (0.7 * physical + 0.3 * arts)
  }
  const dodge = 1 / (1 - Math.min(0.8, b.dodge * 0.7))
  const guard = 1 / (1 - Math.min(0.8, b.guard))
  const lifted = get('max_hp') > 0 ? (get('max_hp') < 10 ? b.hp * get('max_hp') : get('max_hp')) : 0
  const healed = WINDOW * (b.regen + Math.max(0, get('hp_recovery_per_sec_by_max_hp_ratio')) * up)
  const upGuard = 1 / (1 - Math.min(0.9, Math.max(0, get('damage_resistance'))))
  const tough =
    Math.log(endure(b.def, b.hp, b.res, healed)) * (1 - up) +
    Math.log(endure(upDef, b.hp + lifted, b.res, healed) * upGuard) * up +
    Math.log(dodge * guard) +
    0.25 * Math.log(Math.max(1, b.block)) -
    (ALONE.has(sub) ? 0.35 : 0)

  return {
    damage: healer ? 0 : dealt,
    tough,
    heal: Math.log(20 + healing),
    help: helpOf(said, { text, numbers: n }, rhythm, b, summon !== null),
    dp: dpOf(o, n, text, rhythm, trait)
  }
}

/** What the others gain and what the enemies lose. */
export function helpOf(
  talents: Sentence[],
  skill: Sentence,
  rhythm: Rhythm,
  b: Pick<Body, 'atk' | 'def'>,
  summons = false
): number {
  const up = uptimeOf(rhythm)
  let total = summons ? 0.05 : 0
  const count = ({ text, numbers }: Sentence, part: number, isSkill: boolean): void => {
    const n = (key: string): number => numbers.get(key) ?? 0
    const who = alliesOf(text)
    const enemies = /enem|target/i.test(text)
    const given = (key: string): number =>
      isSkill
        ? Math.max(
            0,
            ...text
              .split(/[.;,]/)
              .filter((c) => [...c.matchAll(/\{-?([^}]+)\}/g)].some((m) => lastOf(m[1]) === key))
              .map(alliesOf)
          )
        : who
    const inspire = /inspiration/i.test(text)
    if (inspire) total += part * Math.log(1 + (n('atk') * b.atk) / 800 + (n('def') * b.def) / 3000)
    else if (who > 0) {
      // the part of the sentence with the number has to be about them
      const w = (key: string): number => given(key) * part
      if (n('atk') > 0 && n('atk') < 5) total += w('atk') * Math.log(1 + n('atk'))
      if (n('attack_speed') > 0) total += w('attack_speed') * Math.log(1 + n('attack_speed') / 100)
      if (n('def') > 0) total += w('def') * 0.25 * (n('def') < 5 ? n('def') : n('def') / 500)
      if (n('magic_resistance') > 0)
        total +=
          w('magic_resistance') *
          0.2 *
          (n('magic_resistance') < 3 ? n('magic_resistance') : n('magic_resistance') / 40)
      if (n('max_hp') > 0 && n('max_hp') < 5) total += w('max_hp') * 0.3 * n('max_hp')
      if (n('damage_resistance') > 0) total += w('damage_resistance') * 0.8 * n('damage_resistance')
      if (n('hp_recovery_per_sec') > 0)
        total += w('hp_recovery_per_sec') * (n('hp_recovery_per_sec') / 600)
      if (n('sp') > 0 && n('sp') < 30) total += w('sp') * 0.02 * n('sp')
      if (/dodge/i.test(text)) total += w('prob') * 0.4 * n('prob')
    }
    if (n('sp_recovery_per_sec') > 0) total += (who || 0) * part * 0.6 * n('sp_recovery_per_sec')
    if (enemies) {
      if (n('def') < 0)
        total += part * 0.6 * Math.min(1, n('def') < -1 ? -n('def') / 1000 : -n('def'))
      if (n('magic_resistance') < 0)
        total +=
          part *
          0.4 *
          Math.min(
            1,
            n('magic_resistance') < -1 ? -n('magic_resistance') / 50 : -n('magic_resistance')
          )
      if (n('damage_scale') > 1 && /fragile|taken|take/i.test(text))
        total += part * (/arts/i.test(text) ? 0.7 : 1) * Math.log(n('damage_scale'))
      if (n('scale_delta_to_one') > 1) total += part * 0.23 * (n('scale_delta_to_one') - 1)
      if (n('atk') < 0) total += part * 0.4 * -n('atk')
      if (n('move_speed') < 0) total += part * 0.25 * -n('move_speed')
      if (n('attack_speed') < 0) total += part * 0.3 * (-n('attack_speed') / 100)
      // seconds in which they do nothing
      const often = numbers.get('prob') ?? 1
      const cycle = rhythm.forever ? 4 : rhythm.once ? rhythm.waits : rhythm.lasts + rhythm.waits
      for (const [key, worth] of HOLDS) {
        const seconds = n(key)
        if (seconds <= 0 || seconds > 60) continue
        const share =
          isSkill && rhythm.once
            ? seconds / Math.max(1, cycle)
            : isSkill
              ? up * Math.min(1, (seconds * often) / 1.5)
              : Math.min(1, seconds * often * 0.15)
        total += worth * Math.min(1, share)
      }
      if (n('force') > 0 && isSkill)
        total += 0.06 * n('force') * Math.min(1, 12 / Math.max(3, cycle))
    }
  }
  for (const t of talents) count(t, partOf(t.text), false)
  count(
    skill,
    rhythm.once
      ? Math.min(
          0.6,
          (skill.numbers.get('duration') ?? skill.numbers.get('projectile_delay_time') ?? 0) /
            Math.max(1, rhythm.waits)
        )
      : 0.3 * Math.sqrt(up) + 0.7 * up,
    true
  )
  return total
}
const HOLDS: [string, number][] = [
  ['stun', 0.6],
  ['frozen_duration', 0.6],
  ['cold', 0.2],
  ['sleep', 0.5],
  ['root', 0.4],
  ['unmovable', 0.4],
  ['levitate', 0.5],
  ['fear', 0.4],
  ['silence', 0.15],
  ['sluggish', 0.2]
]

/** Deployment Points a second. */
function dpOf(
  o: Operator,
  n: Map<string, number>,
  text: string,
  rhythm: Rhythm,
  trait: Map<string, number>
): number {
  if (o.profession !== 'PIONEER') return 0
  const said =
    /(?:gains?|recovers?|obtains?|generates?|receives?)[^.]*(DP|Deployment Points)/i.test(text)
  const cost = n.get('cost') ?? 0
  const value = n.get('value') ?? 0
  const cycle = rhythm.forever ? 1 : Math.max(1, rhythm.lasts + rhythm.waits)
  let total = 0
  if (said) {
    if (n.has('cost_period')) total = cost + n.get('cost_period')!
    else if (value > 0 && value < 60) total = value
    else if (cost > 0) {
      // for each attack, or once
      const per = /each attack|every attack|for each|every time|per attack/i.test(text)
      total = per ? cost * Math.max(1, Math.min(8, rhythm.lasts / 2)) : cost
    }
  }
  if (o.subProfessionId === 'charger') total += (trait.get('cost') ?? 1) * cycle * 0.12
  return (total / cycle) * 10
}

/** Branches that turn on where things are placed, which the numbers do not tell. */
const DOUBTS: Record<string, string> = {
  traper: 'What traps do depends on where and when they are placed.',
  summoner: 'What summons do depends on where and when they are placed.',
  craftsman: 'What its devices give is counted only in part.',
  ritualist: 'Elemental Injury is counted only in part.',
  hunter: 'It has to stop attacking to reload, which is not counted.'
}

const spread = (list: number[]): [mean: number, wide: number] => {
  const mean = list.reduce((a, b) => a + b, 0) / Math.max(1, list.length)
  const wide = Math.sqrt(list.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, list.length))
  return [mean, wide || 1]
}

export function rankAk([characters, skills, modules, moduleNumbers]: string[]): Scored[] {
  const table = JSON.parse(characters) as Record<string, Operator>
  const skillTable = JSON.parse(skills) as Record<string, { levels: Level[] }>
  const { charEquip } = JSON.parse(modules) as { charEquip: Record<string, string[]> }
  const numbers = JSON.parse(moduleNumbers) as Record<string, Module>
  const roster = parseAkCharacters(table)
  const all = roster.flatMap((c) => {
    const o = table[c.id]
    if (!MODES[o?.profession]) return []
    const equips = [null, ...(charEquip[c.id] ?? []).flatMap((id) => numbers[id] ?? [])]
    const levels = listOf(o.skills).flatMap((s) => {
      const level = s.skillId ? skillTable[s.skillId]?.levels.at(-1) : undefined
      const token = table[s.overrideTokenKey ?? Object.keys(o.displayTokenDict ?? {})[0] ?? '']
      const summon = token?.phases?.at(-1)?.attributesKeyFrames.at(-1)?.data
      return level ? [{ level, summon: summon?.atk ? summon : null }] : []
    })
    const ways = (levels.length ? levels : [{ level: null, summon: null }]).flatMap((l) =>
      equips.map((m) => measure(o, l.level, m, l.summon))
    )
    return [{ c, o, ways: ways.filter((w) => Object.values(w).every(Number.isFinite)) }]
  })
  return Object.entries(MODES).flatMap(([profession, mode]) => {
    const group = all.filter((a) => a.o.profession === profession)
    const weights = Object.entries(WEIGHTS[profession]) as [Part, number][]
    const scale = new Map(
      weights.map(([p]) => [p, spread(group.map((a) => Math.max(...a.ways.map((w) => w[p]))))])
    )
    const score = (w: Parts): number =>
      weights.reduce((sum, [p, weight]) => {
        const [mean, wide] = scale.get(p)!
        return sum + weight * Math.max(-2.5, Math.min(3, (w[p] - mean) / wide))
      }, 0)
    return group.map(({ c, o, ways }) => ({
      id: c.id,
      name: c.name,
      mode,
      score: Math.max(...ways.map(score)),
      ...(DOUBTS[o.subProfessionId] && { doubt: DOUBTS[o.subProfessionId] })
    }))
  })
}
