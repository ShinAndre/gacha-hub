import {
  FGO_BENCH_VERSION,
  type FgoBench,
  type FgoCard,
  type FgoCe,
  type FgoEffect,
  type FgoNp,
  type FgoSource,
  type FgoStat
} from '../../../shared/fgo-bench'
import { ATLAS, ATLAS_PAGE } from '../fgo/data'

// The data of the game as Atlas Academy publishes them: numbers, not sentences. The formulas are those of its documents
// (github.com/atlasacademy/fgo-docs, battle/damage.md and np.md).

interface Trait {
  id: number
  name: string
  negative?: boolean
}
type Values = Record<string, number | string | number[] | undefined>
interface Buff {
  name: string
  type: string
  detail: string
  ckSelfIndv: Trait[]
  ckOpIndv: Trait[]
  script?: Record<string, unknown>
}
interface Func {
  funcType: string
  funcTargetType: string
  functvals: Trait[]
  funcquestTvals: Trait[]
  buffs: Buff[]
  svals: Values[]
  svals2?: Values[]
  svals3?: Values[]
  svals4?: Values[]
  svals5?: Values[]
}
interface Skill {
  id: number
  num: number
  name: string
  detail: string
  priority: number
  condLimitCount?: number
  functions: Func[]
}
interface Np extends Skill {
  card: string
  npGain: Record<string, number[]>
  npDistribution: number[]
}
export interface FgoServant {
  id: number
  collectionNo: number
  className: string
  attribute: string
  rarity: number
  lvMax: number
  traits: Trait[]
  cards: string[]
  hitsDistribution: Record<string, number[]>
  atkGrowth: number[]
  hpGrowth: number[]
  skills: Skill[]
  classPassive: Skill[]
  appendPassive: { num: number; skill: Skill }[]
  noblePhantasms: Np[]
}
export interface FgoEquip {
  id: number
  collectionNo: number
  name: string
  flag: string
  rarity: number
  lvMax: number
  extraAssets: { faces?: { equip?: Record<string, string> } }
  atkGrowth: number[]
  hpGrowth: number[]
  bondEquipOwner?: number | null
  skills: Skill[]
}
type Rates = Record<string, number>
export interface FgoFiles {
  nice_equip: FgoEquip[]
  /** names of the traits by number */
  nice_trait: Record<string, string>
  NiceCard: Record<
    string,
    Record<
      string,
      {
        adjustAtk: number
        adjustTdGauge: number
        adjustCritical: number
        addAtk: number
        addTdGauge: number
      }
    >
  >
  NiceConstant: Rates
  NiceClassRelation: Record<string, Rates>
  NiceClassAttackRate: Rates
  NiceAttributeRelation: Record<string, Rates>
}
export const FGO_BENCH_FILES: (keyof FgoFiles)[] = [
  'nice_equip',
  'nice_trait',
  'NiceCard',
  'NiceConstant',
  'NiceClassRelation',
  'NiceClassAttackRate',
  'NiceAttributeRelation'
]
export const fgoBenchFile = (name: string): string => `${ATLAS}/export/NA/${name}.json`
export const fgoBenchServant = (id: string): string => `${ATLAS}/nice/NA/servant/${id}`

const CARD: Record<string, FgoCard> = {
  '1': 'arts',
  '2': 'buster',
  '3': 'quick',
  '4': 'extra',
  arts: 'arts',
  buster: 'buster',
  quick: 'quick',
  extra: 'extra'
}
const CARD_TRAIT: Record<string, FgoCard> = {
  cardArts: 'arts',
  cardBuster: 'buster',
  cardQuick: 'quick',
  cardExtra: 'extra'
}

/** What each buff becomes, on who uses it or on the enemy. */
const OWN: Record<string, [FgoStat, 1 | -1]> = {
  upAtk: ['atk', 1],
  downAtk: ['atk', -1],
  upCommandall: ['card', 1],
  downCommandall: ['card', -1],
  upCommandatk: ['cardAtk', 1],
  upDamage: ['power', 1],
  downDamage: ['power', -1],
  upDamageIndividuality: ['power', 1],
  upDamageIndividualityActiveonly: ['power', 1],
  upCriticaldamage: ['crit', 1],
  downCriticaldamage: ['crit', -1],
  upNpdamage: ['np', 1],
  downNpdamage: ['np', -1],
  upDamageSpecial: ['special', 1],
  addDamage: ['flat', 1],
  upDropnp: ['gain', 1],
  downDropnp: ['gain', -1]
}
const FOE: Record<string, [FgoStat, 1 | -1]> = {
  downDefence: ['def', 1],
  downDefencecommandall: ['card', 1],
  addSelfdamage: ['flat', 1]
}
/** These start something else later, or change how the others are counted. */
const UNCOUNTED =
  /Function(MainOnly)?$|^(multiattack|upChagetd|overwriteClassRelation|buffConvert|upCommandatk.+|masterSkillValueUp)$/

/** The others only bring stars, heal or protect. */
const TOUCHES =
  /ATK|DEF|Strength|Overcharge|Affinity|[Dd]amage|NP (Gauge|Gain|gauge)|Card effectiveness|number of hits/

const MINE = new Set(['self', 'ptAll', 'ptFull', 'ptOne', 'ptSelfAnotherFirst'])
const THEIRS = new Set(['enemy', 'enemyAll', 'enemyFull', 'enemyAnother', 'enemyOneAnotherRandom'])

const num = (v: Values[string]): number => (typeof v === 'number' ? v : 0)
/** "alignmentGood" as "Good", "buffBurn" as "Burn state". */
export function traitWords(name: string): string {
  const state = name.startsWith('buff')
  const words = name
    .replace(/^(class|attribute|alignment|gender|field|buff)(?=[A-Z])/, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
  return words.charAt(0).toUpperCase() + words.slice(1) + (state ? ' state' : '')
}

/** One table by level and Overcharge of a number the effect has. */
const table = (f: Func, of: (v: Values) => number): number[][] => {
  const overcharges = [f.svals, f.svals2, f.svals3, f.svals4, f.svals5].filter(
    (s): s is Values[] => !!s
  )
  const all = f.svals.map((_, level) => overcharges.map((o) => of(o[level] ?? f.svals[level])))
  // most of them do not change with the Overcharge, or with the level
  const short = all.map((r) => (r.every((n) => n === r[0]) ? [r[0]] : r))
  return short.every((r) => JSON.stringify(r) === JSON.stringify(short[0])) ? [short[0]] : short
}

function readEffects(
  skill: Skill,
  own: Set<string>
): { effects: FgoEffect[]; left: string[]; damageAt: number } {
  const effects: FgoEffect[] = []
  const left: string[] = []
  const damageAt = skill.functions.findIndex((f) => f.funcType.startsWith('damageNp'))
  const leave = (b: Buff, why = ''): void => {
    const text = [b.name, b.detail].filter(Boolean).join(': ') + why
    if (TOUCHES.test(text) && !left.includes(text)) left.push(text)
  }
  skill.functions.forEach((f, i) => {
    const mine = MINE.has(f.funcTargetType)
    const theirs = THEIRS.has(f.funcTargetType)
    const last = f.svals.at(-1)
    if (!last || (!mine && !theirs)) return
    // only for an event: never on in a normal fight
    if (last.EventId || f.funcquestTvals.some((t) => /^unknown$|[Ee]vent/.test(t.name))) return
    const when: string[] = []
    if (f.funcquestTvals.length)
      when.push(`on a field with ${f.funcquestTvals.map((t) => traitWords(t.name)).join(' or ')}`)
    let vs: FgoEffect['vs']
    if (f.functvals.length) {
      const names = f.functvals.map((t) => t.name)
      if (theirs) vs = { traits: names }
      else if (!names.some((n) => own.has(n))) {
        const states = names.filter((n) => /^buff|Buff$|^unknown$|^holding/.test(n))
        if (!states.length) return
        when.push(
          states.includes('unknown')
            ? 'in a state of its own'
            : `with ${states.map(traitWords).join(' or ')}`
        )
      }
    }
    const pick = last.ActSelectIndex ?? (last.ActSet ? num(last.ActSet) - 1 : undefined)
    const rate = Math.abs(num(last.Rate)) / 1000
    const shared: Omit<FgoEffect, 'id' | 'stat' | 'values'> = {
      ...(typeof pick === 'number' && { pick }),
      ...(rate > 0 && rate < 1 && { chance: rate }),
      ...(damageAt >= 0 && i < damageAt && { before: true }),
      ...(num(last.Turn) > 0 && { turns: num(last.Count) === 1 ? 1 : num(last.Turn) })
    }
    if (num(last.StarHigher)) when.push(`with ${num(last.StarHigher)} stars or more`)
    const id = `${skill.id}.${i}`
    if (f.funcType === 'gainNp' && mine) {
      effects.push({
        ...shared,
        id,
        stat: 'charge',
        values: table(f, (v) => num(v.Value) / 10_000),
        ...(when.length && { when: when.join(', ') })
      })
      return
    }
    for (const b of f.buffs) {
      const known = (mine ? OWN : FOE)[b.type]
      if (!known) {
        if (mine && UNCOUNTED.test(b.type)) leave(b)
        continue
      }
      const [stat, sign] = known
      const more = [...when]
      let against = vs
      let { cards, part } = {} as Pick<FgoEffect, 'cards' | 'part'>
      // on the enemy the card is what it is hit with
      const cardsOf = theirs ? b.ckOpIndv : b.ckSelfIndv
      const named = cardsOf.flatMap((t) => CARD_TRAIT[t.name] ?? [])
      if (named.length) cards = [...new Set(named)]
      if (cardsOf.some((t) => t.name === 'faceCard')) part = 'face'
      if (cardsOf.some((t) => t.name === 'cardNP')) part = 'np'
      const odd = cardsOf.filter(
        (t) => !CARD_TRAIT[t.name] && t.name !== 'faceCard' && t.name !== 'cardNP'
      )
      let as: FgoStat = stat
      if (mine && b.ckOpIndv.length) {
        const names = b.ckOpIndv.filter((t) => !t.negative).map((t) => t.name)
        if (names.includes('criticalHit')) as = 'crit'
        else if (names.every((n) => n === 'unknown')) more.push('against a state of its own')
        else against = { traits: names.filter((n) => n !== 'unknown') }
        if (against && b.script?.checkIndvType) against = { ...against, all: true }
        if (b.ckOpIndv.some((t) => t.negative)) {
          leave(b)
          continue
        }
      }
      if (theirs ? odd.length : b.ckSelfIndv.length && odd.length) {
        leave(b)
        continue
      }
      const under = num(b.script?.HP_LOWER as number)
      const over = num(b.script?.HP_HIGHER as number)
      if (under) more.push(`with HP under ${under / 10}%`)
      if (over) more.push(`with HP over ${over / 10}%`)
      const state = b.script?.INDIVIDUALITIE as Trait | undefined
      if (state && !state.negative && !own.has(state.name))
        more.push(
          state.name === 'unknown'
            ? 'in a state of its own'
            : `${state.name.startsWith('field') ? 'on a field with' : 'with'} ${traitWords(state.name)}`
        )
      if (b.script?.CheckOpponentBuffTypes) more.push('against some states')
      if (last.TriggeredTargetHpRateRange) more.push('against an enemy that has lost HP')
      // it grows by itself, or with the HP that is lost: only its beginning is counted
      if (['ParamAdd', 'ParamAddValue', 'RatioHPLow'].some((k) => num(last[k])))
        leave(b, ' (only its beginning is counted)')
      if (!f.svals.some((v) => num(v.Value))) continue
      const flat = as === 'flat'
      effects.push({
        ...shared,
        id: f.buffs.length > 1 ? `${id}.${b.type}` : id,
        stat: as,
        values: table(f, (v) => (sign * num(v.Value)) / (flat ? 1 : 1000)),
        ...(cards && { cards }),
        ...(part && { part }),
        ...(against && { vs: against }),
        ...(more.length && { when: more.join(', ') })
      })
    }
  })
  return { effects, left, damageAt }
}

const tidy = (s: string): string => s.replace(/\s+/g, ' ').trim()
/** Sentences of the appends carry the place of a number, which is written beside them anyway. */
const sentence = (s: string): string =>
  tidy(s.replace(/ by \{\{[^}]+\}\}%/g, '').replace(/ at \{\{[^}]+\}\}%/g, ''))

const sourceOf = (skill: Skill, own: Set<string>): FgoSource => {
  const { effects, left } = readEffects(skill, own)
  return {
    id: String(skill.id),
    name: tidy(skill.name),
    text: sentence(skill.detail),
    effects,
    left
  }
}

/** States a Noble Phantasm counts, by their number: the game gives them no name of their own. */
function countName(detail: string): string {
  return (
    /number of \[([^\]]+)\]|each \[([^\]]+)\]|\[([^\]]+)\] Special Attack|Special Attack \[([^\]]+)\]/
      .exec(detail)
      ?.slice(1)
      .find(Boolean) ?? 'Stacks'
  )
}

function npOf(np: Np, version: number, own: Set<string>, traits: Map<number, string>): FgoNp {
  const { effects, left, damageAt } = readEffects(np, own)
  const f = np.functions[damageAt]
  let damage: FgoNp['damage']
  if (f) {
    const share = (key: string): number[][] => table(f, (v) => num(v[key]) / 1000)
    const [v] = f.svals
    const name = (id: number): string => traits.get(id) ?? `trait${id}`
    damage = { all: f.funcTargetType === 'enemyAll', values: share('Value') }
    const extra = share('Correction')[0]
    switch (f.funcType) {
      case 'damageNp':
      case 'damageNpPierce':
        break
      case 'damageNpIndividual':
      case 'damageNpStateIndividualFix':
        damage.extra = { traits: [name(num(v.Target))], values: extra }
        break
      case 'damageNpAndOrCheckIndividuality':
        damage.extra = {
          traits: (v.AndCheckIndividualityList as number[]).map(name),
          all: true,
          values: extra
        }
        break
      case 'damageNpRare':
        damage.extra = { traits: ['lowRarity'], values: extra }
        break
      case 'damageNpHpratioLow':
        damage.lowHp = share('Target')
        break
      case 'damageNpIndividualSum':
        if (num(v.Correction))
          damage.each = {
            name: countName(np.detail),
            base: num(v.Value2) / 1000,
            by: num(v.Correction) / 1000,
            most: num(v.ParamAddMaxCount) || 10
          }
        else
          damage.extra = {
            traits: (v.TargetList as number[]).map(name),
            values: share('Value2')[0]
          }
        break
      case 'damageNpBattlePointPhase':
        damage.each = {
          name: 'Master Affinity Level',
          base: num(v.Value2) / 1000,
          by: num(v.Correction) / 1000,
          most: 10
        }
        break
      default:
        left.push('Its damage grows with something the test does not know')
    }
  }
  const gain = np.npGain
  return {
    id: String(np.id),
    name: tidy(np.name),
    text: tidy(np.detail),
    card: CARD[np.card] ?? 'buster',
    version,
    gain: gain.np ?? gain[CARD[np.card]] ?? [0],
    hits: np.npDistribution,
    ...(damage && { damage }),
    effects,
    left
  }
}

/** Craft Essences of a fight like any other, and that of the bond with this Servant. */
const FLAGS = new Set([
  'normal',
  'svtEquipManaExchange',
  'svtEquipEvent',
  'svtEquipEventReward',
  'svtEquipFriendShip'
])

function ceOf(
  e: FgoEquip,
  own: Set<string>,
  servant: number,
  growth: (values: number[]) => number
): FgoCe | null {
  if (!e.collectionNo || !FLAGS.has(e.flag)) return null
  if (e.flag === 'svtEquipFriendShip' && e.bondEquipOwner !== servant) return null
  const broken = (s: Skill): boolean => (s.condLimitCount ?? 0) >= 4
  const join = (list: Skill[]): FgoSource => {
    const all = list.map((s) => sourceOf(s, own))
    return {
      id: String(e.id),
      name: tidy(e.name),
      text: all.map((s) => s.text).join(' '),
      effects: all.flatMap((s) => s.effects),
      left: all.flatMap((s) => s.left)
    }
  }
  const normal = join(e.skills.filter((s) => !broken(s)))
  const max = e.skills.some(broken) ? join(e.skills.filter(broken)) : normal
  if (!max.effects.length) return null
  return {
    id: String(e.id),
    name: tidy(e.name),
    icon: Object.values(e.extraAssets.faces?.equip ?? {})[0] ?? '',
    rarity: e.rarity,
    levels: e.lvMax,
    atk: growth(e.atkGrowth.slice(0, e.lvMax)),
    hp: growth(e.hpGrowth.slice(0, e.lvMax)),
    normal,
    max
  }
}

const share = (rates: Rates | undefined): Rates =>
  Object.fromEntries(Object.entries(rates ?? {}).map(([k, v]) => [k, v / 1000]))
const powerOf = (k: Skill): number =>
  num(k.functions.find((f) => f.funcType.startsWith('damageNp'))?.svals[0].Value)
const versionsOf = <T extends Skill>(list: T[]): T[] =>
  [...list].sort((a, b) => a.priority - b.priority || powerOf(a) - powerOf(b))

/** What a Servant can be tested with. */
export function fgoBench(files: FgoFiles, s: FgoServant): FgoBench {
  if (!s?.atkGrowth?.length || !s.noblePhantasms) throw new Error(`no data for Servant ${s?.id}`)
  const own = new Set(s.traits.map((t) => t.name))
  const traits = new Map(Object.entries(files.nice_trait).map(([id, name]) => [Number(id), name]))
  // most Craft Essences grow like many others
  const growths: number[][] = []
  const known = new Map<string, number>()
  const growth = (values: number[]): number => {
    const key = values.join()
    if (!known.has(key)) known.set(key, growths.push(values) - 1)
    return known.get(key)!
  }
  const c = files.NiceConstant
  const place = (id: string): { atk: number[]; np: number[] } => {
    const all = Object.values(files.NiceCard[id])
    return { atk: all.map((o) => o.adjustAtk / 1000), np: all.map((o) => o.adjustTdGauge / 1000) }
  }
  const slots = [...new Set(s.skills.map((k) => k.num))].sort((a, b) => a - b)
  const nps = versionsOf(s.noblePhantasms.filter((n) => n.functions.length > 0)).map(
    (n, _, all) => {
      const earlier = all.filter((o) => o.name === n.name && o.card === n.card)
      return npOf(n, earlier.indexOf(n) + 1, own, traits)
    }
  )
  const gain = s.noblePhantasms.at(-1)?.npGain
  return {
    version: FGO_BENCH_VERSION,
    characterId: String(s.collectionNo),
    className: s.className,
    attribute: s.attribute,
    rarity: s.rarity,
    lvMax: s.lvMax,
    atk: s.atkGrowth,
    hp: s.hpGrowth,
    deck: s.cards.map((x) => CARD[x] ?? 'buster'),
    hits: {
      arts: s.hitsDistribution['1'] ?? [100],
      buster: s.hitsDistribution['2'] ?? [100],
      quick: s.hitsDistribution['3'] ?? [100],
      extra: s.hitsDistribution['4'] ?? [100]
    },
    gain: {
      arts: gain?.arts ?? [0],
      buster: gain?.buster ?? [0],
      quick: gain?.quick ?? [0],
      extra: gain?.extra ?? [0]
    },
    classRate: (files.NiceClassAttackRate[s.className] ?? 1000) / 1000,
    classes: share(files.NiceClassRelation[s.className]),
    attributes: share(files.NiceAttributeRelation[s.attribute]),
    rules: {
      cards: { arts: place('1'), buster: place('2'), quick: place('3'), extra: place('4') },
      firstBuster: files.NiceCard['2']['1'].addAtk / 1000,
      firstArts: files.NiceCard['1']['1'].addTdGauge / 1000,
      rate: c.ATTACK_RATE / 1000,
      crit: c.CRITICAL_ATTACK_RATE / 1000,
      critNp: c.CRITICAL_TD_POINT_RATE / 1000,
      busterChain: c.CHAINBONUS_BUSTER_RATE / 1000,
      artsChain: c.CHAINBONUS_ARTS_RATE / 1000,
      extraSame: c.EXTRA_ATTACK_RATE_GRAND / 1000,
      extra: c.EXTRA_ATTACK_RATE_SINGLE / 1000,
      low: c.ATTACK_RATE_RANDOM_MIN / 1000,
      high: c.ATTACK_RATE_RANDOM_MAX / 1000
    },
    skills: slots.map((slot) =>
      versionsOf(s.skills.filter((k) => k.num === slot)).map((k) => ({
        ...sourceOf(k, own),
        slot
      }))
    ),
    passives: s.classPassive
      .map((k) => sourceOf(k, own))
      .filter((k) => k.effects.length + k.left.length > 0),
    appends: s.appendPassive
      .map((a) => ({ ...sourceOf(a.skill, own), slot: a.num }))
      .filter((a) => a.effects.length > 0),
    nps,
    ces: files.nice_equip
      .flatMap((e) => ceOf(e, own, s.id, growth) ?? [])
      .sort((a, b) => b.rarity - a.rarity || a.name.localeCompare(b.name)),
    growths,
    sources: [{ label: 'Atlas Academy', url: `${ATLAS_PAGE}/${s.collectionNo}` }]
  }
}
