import {
  BENCH_SLOTS,
  BENCH_VERSION,
  type Bench,
  type BenchAdd,
  type BenchBonus,
  type BenchGrowth,
  type BenchHit,
  type BenchKind,
  type BenchLevel,
  type BenchMove,
  type BenchPart,
  type BenchSlot,
  type BenchStat,
  type BenchText
} from '../../../shared/bench'
import { SRH } from '../hsr/characters'
import { ELATION_ADDS, ELATION_HITS, ELATION_TEXTS, elationStart } from './elation'
import { SAID } from './said'
import { bonusesOf, given, hitsOf, textOf, type GameText } from './text'

type Files<T> = Record<string, T>
interface Properties {
  type: string
  value: number
}
interface RawCharacter {
  id: string
  path: string
  element: string
  max_sp: number | null
  ranks: string[]
  skills: string[]
  skill_trees: string[]
}
interface RawSkill extends GameText {
  id: string
  name: string
  type: string
  type_text: string
  icon: string
}
type Growing = { base: number; step: number }
type Promotion = Record<'hp' | 'atk' | 'def', Growing> &
  Partial<Record<'spd' | 'crit_rate' | 'crit_dmg', Growing>>
interface RawTrace extends GameText {
  id: string
  name: string
  icon: string
  levels: { properties: Properties[] }[]
  level_up_skills: { id: string }[]
}
interface Affixes {
  affixes: Record<string, { property: string; base: number; step: number; step_num?: number }>
}

export interface BenchFiles {
  characters: Files<RawCharacter>
  character_promotions: Files<{ values: Promotion[] }>
  character_skills: Files<RawSkill>
  character_skill_trees: Files<RawTrace>
  character_ranks: Files<{
    id: string
    name: string
    desc: string
    icon: string
    level_up_skills: { id: string; num: number }[]
  }>
  light_cones: Files<{ id: string; name: string; rarity: number; path: string; icon: string }>
  light_cone_promotions: Files<{ values: Promotion[] }>
  light_cone_ranks: Files<GameText & { properties: Properties[][] }>
  relic_sets: Files<{
    id: string
    name: string
    desc: string[]
    properties: Properties[][]
    icon: string
  }>
  relic_main_affixes: Files<Affixes>
  relic_sub_affixes: Files<Affixes>
}
export const BENCH_FILES: (keyof BenchFiles)[] = [
  'characters',
  'character_promotions',
  'character_skills',
  'character_skill_trees',
  'character_ranks',
  'light_cones',
  'light_cone_promotions',
  'light_cone_ranks',
  'relic_sets',
  'relic_main_affixes',
  'relic_sub_affixes'
]
export const benchFile = (name: string): string => `${SRH}index_new/en/${name}.json`

const STAT_OF: Record<string, BenchStat> = {
  AttackAddedRatio: 'atkP',
  AttackDelta: 'atk',
  HPAddedRatio: 'hpP',
  HPDelta: 'hp',
  DefenceAddedRatio: 'defP',
  DefenceDelta: 'def',
  SpeedAddedRatio: 'spdP',
  SpeedDelta: 'spd',
  BaseSpeed: 'spd',
  CriticalChanceBase: 'cr',
  CriticalDamageBase: 'cd',
  BreakDamageAddedRatioBase: 'be',
  StatusProbabilityBase: 'ehr',
  StatusResistanceBase: 'res',
  SPRatioBase: 'err',
  HealRatioBase: 'heal',
  AllDamageTypeAddedRatio: 'dmg',
  ElationDamageAddedRatioBase: 'elation'
}
const SPOKEN: Record<string, string> = { Thunder: 'Lightning' }
const ELEMENTS = /(Physical|Fire|Ice|Lightning|Wind|Quantum|Imaginary) (?:DMG|RES PEN)/g

/** The stat a property of the game raises; none for the damage of another element. */
const statOf = (type: string, element: string): BenchStat | undefined =>
  type === `${element}AddedRatio` ? 'dmg' : STAT_OF[type]
const addsOf = (list: Properties[], element: string): BenchAdd[] =>
  list.flatMap(({ type, value }) => {
    const stat = statOf(type, element)
    return stat ? [{ stat, value }] : []
  })

/**
 * The sentences of a text as bonuses, without what is already among the `listed` properties and what is for other
 * elements.
 */
function readPart(
  text: GameText,
  id: string,
  element: string,
  listed: Properties[][] = []
): { bonuses: BenchBonus[]; left: BenchText[] } {
  const known = ELATION_TEXTS[id]
  if (known && text.params[0]?.length === known.numbers) {
    // the second level of an ascension is of an Eidolon of Aha
    const params = known.first ? text.params.slice(0, 1) : text.params
    const whole = text.desc.replace(/#(\d+)\[[^\]]*\]/g, '«$1»').replace(/\s+/g, ' ')
    return { bonuses: given(params.map(known.gives), textOf(whole, params), id), left: [] }
  }
  const { bonuses, left } = bonusesOf(text, id, SAID[id])
  const spoken = SPOKEN[element] ?? element
  const taken = (listed[0] ?? []).map(({ type, value }) => ({
    stat: statOf(type, element) ?? (type.endsWith('AddedRatio') ? 'dmg' : undefined),
    value
  }))
  const kept = bonuses.filter((b) => {
    const named = [...b.text.matchAll(ELEMENTS)].map((m) => m[1])
    const known = taken.findIndex(
      (t) => t.stat === b.stat && !b.need && !b.only && Math.abs(t.value - b.values[0]) < 0.0006
    )
    if (known >= 0) {
      taken.splice(known, 1)
      return false
    }
    return !((b.stat === 'dmg' || b.stat === 'pen') && named.length > 0 && !named.includes(spoken))
  })
  const said = ({ text: t }: BenchText): boolean =>
    // a property the text says again
    !(listed[0]?.length && !/when|after|if|while/i.test(t))
  return { bonuses: kept, left: left.filter(said) }
}

const KIND_OF: Record<string, [BenchKind, BenchLevel]> = {
  Normal: ['basic', 'basic'],
  BPSkill: ['skill', 'skill'],
  Assist: ['skill', 'skill'],
  Ultra: ['ult', 'ult'],
  Talent: ['talent', 'talent'],
  MemospriteSkill: ['memo', 'memo'],
  MemospriteTalent: ['memo', 'memo'],
  ElationDamage: ['elation', 'elation']
}

/**
 * What the sentences leave to who plays: how many hits, or which of two ways. Each is for the number of hits it was
 * written for, and is not used if the game changes the text.
 */
const SPECIAL: Record<
  string,
  { hits: number; fix?: (h: BenchHit[], params: number[][]) => BenchHit[]; uses?: number }
> = {
  // three Rainblades with all the stacks, then Stygian Resurge
  '130803': {
    hits: 3,
    fix: ([a, b, c]) => [{ ...a, times: [3] }, { ...b, times: [12] }, c]
  },
  // Lightning-Lord: three hits, and a quarter of each to the enemies beside
  '120404': {
    hits: 1,
    fix: ([a]) => [
      { ...a, times: [3] },
      { ...a, to: 'near', times: [3], values: a.values.map((v) => v / 4) }
    ]
  },
  // Slash or Cull: the second, which is the stronger
  '122103': { hits: 5, fix: (h) => h.slice(2) },
  // both ways are also moves of their own
  '800103': { hits: 3, fix: () => [] },
  '800203': { hits: 3, fix: () => [] },
  // the whole is said first, then its parts
  '140811': { hits: 3, fix: ([a]) => [a] },
  // the other half is dealt by somebody else
  '150905': { hits: 2, fix: ([a]) => [{ ...a, to: 'all' }] },
  '150805': { hits: 2, fix: ([a]) => [{ ...a, to: 'all' }] },
  '1141307': { hits: 2, fix: (h) => h.map((x) => ({ ...x, times: [16] })) },
  '140102': {
    hits: 2,
    fix: ([a, b]) => [
      { ...a, times: [3] },
      { ...b, times: [2] }
    ]
  },
  '140109': { hits: 3, fix: ([a, b, c]) => [{ ...a, times: [3] }, { ...b, times: [2] }, c] },
  '131718': {
    hits: 3,
    fix: ([a, b, c]) => [{ ...a, times: [2] }, { ...b, times: [2] }, c]
  },
  '131203': { hits: 3, fix: ([a, b, c]) => [a, { ...b, times: [2] }, c] },
  '151022': { hits: 4, fix: (h) => h.slice(2) },
  '140502': { hits: 2, fix: ([a, b]) => [a, { ...b, times: [4] }] },
  // with about 24 Gem Energy, spent three at a time
  '150809': { hits: 2, fix: ([a, b]) => [a, { ...b, times: [8] }] },
  '140603': { hits: 2, fix: ([a, b]) => [a, { ...b, to: 'all' }] },
  // those beside are hit only while the Counter is enhanced
  '110704': { hits: 1, fix: ([a]) => [a, { ...a, to: 'near', values: [0] }] },
  // 60% of the times one more after the last, up to three
  '122408': { hits: 1, fix: ([a]) => [{ ...a, times: [4.176] }] },
  // four in one attack, each stronger than the one before up to the third
  '1140702': {
    hits: 1,
    fix: ([a], p) => [{ ...a, values: p.map((x) => (x[1] + x[2] + 2 * x[3]) / 4) }]
  },
  '122008': { hits: 1, uses: 6 },
  '122009': { hits: 1, uses: 0 }
}
/** What Demiurge gives to each of the others: nothing for who gives it. */
const FOR_OTHERS = /^11415(?:1[4-9]|2[0-6])$/

/**
 * Bonuses that need something most fights or most characters do not have start switched off: one attack only, a
 * defeated enemy, a memosprite or a summon who is tested has not, a team that is not of four.
 */
const SHORT =
  /until the end of (?:the|their|its|his|her) first attack|enemy target gets defeated|defeating an enemy/
function startsOff(
  text: string,
  has: { memo: boolean; summon: boolean; implant: boolean }
): boolean {
  // of two effects that exclude each other only the one for who is alone starts on
  if (/^At least \d characters:/.test(text)) return true
  if (SHORT.test(text) || /number of ally targets on the field is not equal/.test(text)) return true
  if (!has.memo && /wearer's memosprite (?:is on|attacks)/.test(text)) return true
  if (!has.summon && /summoned by the wearer is on/.test(text)) return true
  return !has.implant && /Weakness implanted by the wearer/.test(text)
}

const growthOf = (values: Promotion[]): BenchGrowth =>
  values.map((v) => ({
    base: { hp: v.hp.base, atk: v.atk.base, def: v.def.base },
    step: { hp: v.hp.step, atk: v.atk.step, def: v.def.step }
  }))

const SLOT_GROUP: Record<BenchSlot, string> = {
  head: '51',
  hands: '52',
  body: '53',
  feet: '54',
  sphere: '55',
  rope: '56'
}

/** Of a kit and its later version, whose ids begin with one more 1, only the later. */
const latest = (ids: string[]): string[] => ids.filter((id) => !ids.includes(`1${id}`))

/** Everything a build of a Star Rail character can be tested with. */
export function hsrBench(files: BenchFiles, id: string): Bench {
  const c = files.characters[id]
  const values = files.character_promotions[id]?.values
  if (!c || !values?.length) throw new Error(`StarRailRes: no data to test ${id}`)
  const { element } = c
  // the skills of memosprites begin with one more 1 too, but replace nothing
  const replaced = (s: string): boolean => {
    const later = c.skills.includes(`1${s}`) && files.character_skills[`1${s}`]
    return Boolean(later) && !(later as RawSkill).type.startsWith('Memosprite')
  }
  const skills = c.skills.flatMap((s) => {
    const skill = replaced(s) ? undefined : files.character_skills[s]
    return skill && KIND_OF[skill.type] ? [skill] : []
  })
  const moves: BenchMove[] = []
  let memo: Bench['memo']
  /** what a text adds to other moves */
  const added: Record<string, BenchHit[]> = {}
  for (const s of skills) {
    const adds = ELATION_ADDS[s.id]
    const hits = adds ? hitsOf(s) : []
    if (!adds || hits.length !== adds.hits) continue
    for (const [to, list] of Object.entries(adds.to(hits, s.params)))
      added[to] = [...(added[to] ?? []), ...list.map((h) => ({ ...h, level: KIND_OF[s.type][1] }))]
  }
  for (const s of skills) {
    const [kind, level] = KIND_OF[s.type]
    const size =
      /Max HP (?:is )?equals? to #(\d+)\[[^\]]*\]% of (?:that of )?[^.]*?(?:Max HP|['’]s)(?: plus #(\d+))?/.exec(
        s.desc
      )
    if (size && /[Mm]emosprite|initial/.test(s.desc))
      memo = {
        hp: s.params.map((p) => p[Number(size[1]) - 1]),
        plus: s.params.map((p) => (size[2] ? p[Number(size[2]) - 1] : 0))
      }
    if (FOR_OTHERS.test(s.id)) continue
    const special = SPECIAL[s.id]
    let hits = hitsOf(s)
    const same = special?.hits === hits.length
    if (same && special.fix) hits = special.fix(hits, s.params)
    const own = ELATION_HITS[s.id]
    if (own?.hits === hits.length) hits = own.fix(hits, s.params)
    if (ELATION_ADDS[s.id]?.hits === hits.length) hits = hits.filter((h) => h.of !== 'elation')
    hits = [...hits, ...(added[s.id] ?? [])]
    if (hits.length === 0) continue
    // the same under two ids
    if (moves.some((m) => m.name === s.name && JSON.stringify(m.hits) === JSON.stringify(hits)))
      continue
    moves.push({
      id: s.id,
      name: s.name,
      kind: kind === 'talent' && /Follow-[Uu]p ATK|Counter/.test(s.desc) ? 'follow' : kind,
      type: s.type_text,
      icon: `${SRH}${s.icon}`,
      level,
      levels: s.params.length,
      hits,
      ...(same && special.uses !== undefined && { uses: special.uses })
    })
  }
  const talents = skills.map((s) => {
    const [, level] = KIND_OF[s.type]
    const part = readPart(s, s.id, element)
    // it needs Aeon ★ Aha in the team, who alone always has it
    const ascends = /^Faces of Elation/.test(s.name) && id !== '1511'
    return {
      id: s.id,
      name: s.name,
      icon: `${SRH}${s.icon}`,
      level,
      left: part.left,
      bonuses: part.bonuses.map((b) =>
        // the speed is that of the memosprite, not of who called it
        // the Emanator is somebody else
        ascends ||
        s.id === '151102' ||
        FOR_OTHERS.test(s.id) ||
        (level === 'memo' && b.stat.startsWith('spd'))
          ? { ...b, start: 0 }
          : b
      )
    }
  })
  const words = skills.map((s) => s.desc).join(' ')
  const has = {
    memo: skills.some((s) => s.type.startsWith('Memosprite')),
    summon: /[Ss]ummon/.test(words),
    implant: /(?:implant|inflict|[Aa]dd)\w* [^.]*Weakness/.test(words)
  }
  const fits = (part: ReturnType<typeof readPart>): ReturnType<typeof readPart> => ({
    ...part,
    bonuses: part.bonuses.map((b) => (startsOff(b.text, has) ? { ...b, start: 0 } : b))
  })
  const main = (slot: BenchSlot): Bench['mains'][BenchSlot] =>
    Object.values(files.relic_main_affixes[SLOT_GROUP[slot]].affixes).map((a) => {
      const stat = statOf(a.property, element)
      const value = a.base + a.step * 15
      return { field: a.property, value, ...(stat && { add: { stat, value } }) }
    })
  return {
    version: BENCH_VERSION,
    characterId: id,
    element,
    energy: c.max_sp ?? 0,
    growth: growthOf(values),
    spd: values[0].spd?.base ?? 100,
    cr: values[0].crit_rate?.base ?? 0.05,
    cd: values[0].crit_dmg?.base ?? 0.5,
    moves,
    ...(memo && { memo }),
    ...(c.path === 'Elation' && { elation: elationStart(id) }),
    points: latest(c.skill_trees).flatMap((t) => {
      const skill = files.character_skill_trees[t]?.level_up_skills[0]?.id
      const kind = skill && KIND_OF[files.character_skills[skill]?.type]
      return kind ? [{ id: t, level: kind[1] }] : []
    }),
    talents: talents.filter((t) => t.bonuses.length > 0 || t.left.length > 0),
    traces: latest(c.skill_trees).flatMap((t) => {
      const trace = files.character_skill_trees[t]
      const given = trace?.levels[0]?.properties ?? []
      if (!trace || (!trace.desc && given.length === 0)) return []
      return [
        {
          id: trace.id,
          name: trace.name,
          icon: `${SRH}${trace.icon}`,
          adds: addsOf(given, element),
          ...fits(readPart(trace, trace.id, element))
        }
      ]
    }),
    eidolons: latest(c.ranks).map((r) => {
      const rank = files.character_ranks[r]
      return {
        id: rank.id,
        name: rank.name,
        icon: `${SRH}${rank.icon}`,
        adds: [],
        ...readPart({ desc: rank.desc, params: [[]] }, `e${rank.id}`, element),
        raises: rank.level_up_skills.flatMap(({ id: s, num }) => {
          const kind = KIND_OF[files.character_skills[s]?.type ?? '']
          return kind ? [{ level: kind[1], by: num }] : []
        })
      }
    }),
    cones: Object.values(files.light_cones)
      .filter((l) => l.path === c.path && files.light_cone_ranks[l.id])
      .map((l) => {
        const text = files.light_cone_ranks[l.id]
        return {
          id: l.id,
          name: l.name,
          rarity: l.rarity,
          icon: `${SRH}${l.icon}`,
          growth: growthOf(files.light_cone_promotions[l.id].values),
          adds: text.properties.map((p) => addsOf(p, element)),
          ...fits(readPart(text, l.id, element, text.properties))
        }
      })
      .sort((a, b) => b.rarity - a.rarity || a.name.localeCompare(b.name)),
    sets: Object.values(files.relic_sets).map((s) => {
      const part = (i: number): BenchPart => ({
        adds: addsOf(s.properties[i] ?? [], element),
        ...fits(
          readPart({ desc: s.desc[i], params: [[]] }, `${s.id}.${i}`, element, [
            s.properties[i] ?? []
          ])
        )
      })
      return {
        id: s.id,
        name: s.name,
        icon: `${SRH}${s.icon}`,
        planar: s.desc.length < 2,
        two: part(0),
        ...(s.desc.length > 1 && { four: part(1) })
      }
    }),
    mains: Object.fromEntries(BENCH_SLOTS.map((s) => [s, main(s)])) as Bench['mains'],
    subs: Object.values(files.relic_sub_affixes['5'].affixes).flatMap((a) => {
      const stat = STAT_OF[a.property]
      const best = a.base + a.step * (a.step_num ?? 2)
      return stat ? [{ field: a.property, stat, best, middle: (a.base + best) / 2 }] : []
    }),
    sources: [{ label: 'StarRailRes', url: 'https://github.com/Mar-7th/StarRailRes' }]
  }
}
