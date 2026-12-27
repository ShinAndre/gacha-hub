import type { Scored } from './calculated'

// Arknights: Endfield: a minute of a fight of a team of four, from the tables of the game. The numbers of a skill are
// named rows ("Bonus DMG Multiplier per Infliction Stack"), and what it does besides is told in its text.

interface Words {
  id: string | number
}
interface Value {
  key: string
  value: number
  valueStr?: string
}
interface Patch {
  blackboard: Value[]
  coolDown: number
  costValue: number
  subDescDataList: { name: Words; desc: string }[]
}
interface Effect {
  desc: Words
  dataList: {
    attachBuff: { blackboard: Value[] }
    attachSkill: { blackboard: Value[]; skillId: string }
    skillBbModifier: { bbKey: string; floatValue: number; skillId: string }
    skillParamModifier: { skillId: string }
  }[]
}
interface Growth {
  skillGroupMap: Record<string, { skillGroupType: number; desc: Words; skillIdList: string[] }>
  talentNodeMap: Record<
    string,
    { passiveSkillNodeInfo?: { index: number; level: number; talentEffectId: string } }
  >
}
interface Person {
  name: Words
  profession: number
  charTypeId: string
  mainAttrType: number
  subAttrType: number
  attributes: { Attribute: { attrs: { attrType: number; attrValue: number }[] } }[]
}

export type Role = 'DPS' | 'Support' | 'Defender'
export interface Row {
  label: string
  value: number
  percent: boolean
}
export interface Move {
  cooldown: number
  cost: number
  rows: Row[]
}
export interface Skill {
  kind: 'basic' | 'battle' | 'ultimate' | 'combo'
  text: string
  moves: Move[]
}
export interface Operator {
  id: string
  name: string
  role: Role
  /** Physical, Heat, Electric, Cryo or Nature */
  element: string
  atk: number
  /** Strength, Agility, Intellect and Will by their numbers in the game */
  attributes: Record<number, number>
  main: number
  sub: number
  skills: Skill[]
  talents: string[]
}

const ELEMENTS: Record<string, string> = {
  Physical: 'Physical',
  Fire: 'Heat',
  Pulse: 'Electric',
  Cryst: 'Cryo',
  Natural: 'Nature'
}
/** Guards, casters and strikers deal damage; vanguards and supporters are there for the team. */
export const roleOf = (profession: number): Role =>
  profession === 2 ? 'Defender' : profession === 4 || profession === 7 ? 'Support' : 'DPS'
const KINDS = ['basic', 'battle', 'ultimate', 'combo'] as const

/** "DMG +{dmg:0%} for {time:0}s" with the values of the effect; what has none is left out. */
export function fill(text: string, values: Map<string, number>): string {
  return text
    .replace(/<[^>]*>/g, '')
    .replace(/\{([^{}:]+)(?::([^{}]*))?\}/g, (_, sum: string, form = '') => {
      const parts = sum.split(/(?=[+-])/).map((p) => {
        const sign = p.startsWith('-') ? -1 : 1
        const name = p.replace(/^[+-]/, '').trim()
        return sign * (/^[\d.]+$/.test(name) ? Number(name) : (values.get(name) ?? NaN))
      })
      const n = parts.reduce((a, b) => a + b, 0)
      if (!Number.isFinite(n)) return '?'
      return form.includes('%')
        ? `${Math.round(n * 1e4) / 100}%`
        : String(Math.round(n * 1e3) / 1e3)
    })
    .replace(/[ \t]+/g, ' ')
}
const valuesOf = (list: Value[]): [string, number][] =>
  list.filter((v) => !v.valueStr).map((v) => [v.key, v.value])

export function rowOf(label: string, desc: string): Row | undefined {
  const m = /^-?([\d.]+)(%?)/.exec(desc)
  return m ? { label, value: Number(m[1]) / (m[2] ? 100 : 1), percent: m[2] === '%' } : undefined
}

/** The numbers of the texts are longer than a number can be here: they stay text. */
const readTable = (text: string): unknown =>
  JSON.parse(text.replace(/("id": ?)(-?\d{10,})/g, '$1"$2"'))

/** The people with all they do at the highest level. The texts come in the order of `efCalculation`. */
export function operatorsIn(texts: string[]): Operator[] {
  const [people, growth, patches, effects, words] = texts.map(readTable) as [
    Record<string, Person>,
    Record<string, Growth>,
    Record<string, { SkillPatchDataBundle: Patch[] }>,
    Record<string, Effect>,
    Record<string, string>
  ]
  const say = (w: Words): string => words[String(w.id)] ?? ''
  const top = (id: string): Patch | undefined => patches[id]?.SkillPatchDataBundle.at(-1)
  return Object.entries(people).flatMap(([id, p]): Operator[] => {
    const g = growth[id]
    // the Endministrator is there three times
    if (!g || id === 'chr_0003_endminf' || id === 'chr_9000_endmin') return []
    const stat = new Map(
      p.attributes.at(-1)!.Attribute.attrs.map((a) => [a.attrType, a.attrValue] as const)
    )
    const skills = Object.values(g.skillGroupMap).map((s): Skill => {
      const found = s.skillIdList.flatMap((k) => top(k) ?? [])
      return {
        kind: KINDS[s.skillGroupType],
        text: fill(say(s.desc), new Map(valuesOf(found[0]?.blackboard ?? []))),
        moves: found.map((m) => ({
          cooldown: m.coolDown,
          cost: m.costValue,
          rows: m.subDescDataList.flatMap((r) => rowOf(say(r.name), r.desc) ?? [])
        }))
      }
    })
    const best = new Map<number, { level: number; talentEffectId: string }>()
    for (const { passiveSkillNodeInfo: n } of Object.values(g.talentNodeMap))
      if (n?.talentEffectId && n.level >= (best.get(n.index)?.level ?? 0)) best.set(n.index, n)
    const talents = [...best.values()].flatMap(({ talentEffectId }) => {
      const e = effects[talentEffectId]
      if (!e) return []
      const values = new Map<string, number>()
      const put = (list: Value[]): void => valuesOf(list).forEach(([k, v]) => values.set(k, v))
      // first the skill it changes, then what it puts in its place
      for (const d of e.dataList)
        for (const k of [
          d.skillParamModifier.skillId,
          d.skillBbModifier.skillId,
          d.attachSkill.skillId
        ])
          put(top(k)?.blackboard ?? [])
      for (const d of e.dataList) {
        put(d.attachBuff.blackboard)
        put(d.attachSkill.blackboard)
        if (d.skillBbModifier.bbKey)
          values.set(d.skillBbModifier.bbKey, d.skillBbModifier.floatValue)
      }
      return [fill(say(e.desc), values)]
    })
    return [
      {
        id,
        name: say(p.name),
        role: roleOf(p.profession),
        element: ELEMENTS[p.charTypeId] ?? p.charTypeId,
        atk: stat.get(2) ?? 0,
        attributes: Object.fromEntries([39, 40, 41, 42].map((k) => [k, stat.get(k) ?? 0])),
        main: p.mainAttrType,
        sub: p.subAttrType,
        skills,
        talents
      }
    ]
  })
}

/** How many debuff stacks there are on the enemy when a skill asks for them: 4 at most. */
const STACKS = 3
/** Those of arts are used up more often. */
const INFLICTED = 2
const WORDS: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7 }
/** "5 hits", "a 6-sequence flurry", "2 thrust sequences" */
const countIn = (text: string): number => {
  const m =
    /\b(\d+|two|three|four|five|six|seven)[ -](?:\w+ )?(?:hits?|sequences?|slashes)\b/i.exec(text)
  return m ? (WORDS[m[1].toLowerCase()] ?? Number(m[1])) : 1
}

/** Hits that only the texts tell of, or the files not at all: how many times a row counts. */
const COUNTS: Record<string, [row: RegExp, times: number, skill?: Skill['kind']][]> = {
  // seven slashes, and the last has a row of its own
  chr_0005_chen: [[/^Slash/, 6]],
  chr_0018_dapan: [[/^Aerial Flurry/, 6]],
  // a hit every 0.3 s for 3 s
  chr_0025_ardelia: [[/^DMG Multiplier$/, 10, 'ultimate']],
  // only with four flames, every other time
  chr_0016_laevat: [[/^(?:During Ultimate: )?Additional ATK/, 0.5]],
  // the pet strikes four times; in 7 s there are some 35 shots
  chr_0017_yvonne: [
    [/^Energy DMG/, 4],
    [/^BATK DMG/, 35]
  ],
  // five blades on average, and the last strikes six times as hard
  chr_0030_zhuangfy: [
    [/Thunder Strike DMG/, 10],
    [/per Status Level/, 10 * STACKS]
  ],
  chr_0034_typhoea: [
    [/^ABATK DMG/, 4],
    [/^Normal Hail/, 4],
    [/^Area DMG Over Time/, 6]
  ],
  chr_0029_pograni: [[/^Harass DMG/, 4]]
}
/** Strikes that are in no row, for each battle skill (or ultimate), times ATK. */
const MORE: Record<string, { battle?: number; ultimate?: number; team?: number }> = {
  // Bolt Rush leaves as many Sunderizations as the level of the Electrification; a Crush sets them off
  chr_0037_minghe: { battle: 0.7 * STACKS * 3.3 * 1.5, ultimate: STACKS * 3.3 * 1.5, team: 0.05 },
  // each Power Shot sets off a Nature Burst, 1.3 times as strong
  chr_0034_typhoea: { battle: 2 * 2.33 * 1.3, ultimate: 3 * 2.33 * 1.3 },
  // 13% of all that the target takes comes back, and area attacks reach it through the Inksoul too
  chr_0036_jsspsi: { team: 0.25 }
}

/** What the rows of a skill add up to, times ATK. */
export function strikeOf(id: string, rows: Row[], text: string, kind?: Skill['kind']): number {
  const num = (re: RegExp): number | undefined => rows.find((r) => re.test(r.label))?.value
  const seen = new Map<string, number>()
  for (const r of rows) {
    const { label } = r
    const times = /DMG:? ?(?:Multiplier|x)$/i.test(label)
    if (!r.percent && !times) continue
    if (
      /Suscept|Amp\b|Boost|Chance|Rate|Slow|Weakness|Protection|Ratio|Haste|Shield|Treatment|Stagger|Bonus$|Critical|Burst DMG/i.test(
        label
      )
    )
      continue
    if (!/DMG|Multiplier|ATK|Slash|SEQ|Explosion|Arrows/i.test(label)) continue
    const known = COUNTS[id]?.find(
      ([re, , only]) => re.test(label) && (!only || only === kind)
    )?.[1]
    let n = known ?? 1
    if (known === undefined) {
      if (/per (?:\w+ )?(?:Stack|Status Level|Hot)|per Vulnerab/i.test(label))
        n = /Infliction/.test(label) ? INFLICTED : STACKS
      else if (/over time/i.test(label) && !/total/i.test(label))
        n = (num(/^Duration|Zone Duration/) ?? 5) / (num(/DMG.*Interval/) ?? 1)
      else if (/per SEQ/i.test(label)) n = countIn(text)
    }
    // one or the other: "Against Solidified Enemies", "Early Rogue Wave", "Enhanced SEQ 3"
    const same = label
      .replace(/ Against .*$/, '')
      .replace(/^(?:Early|Enhanced|During Ultimate:) /, '')
      .replace(/Bonus DMG/, 'More DMG')
    seen.set(same, Math.max(seen.get(same) ?? 0, r.value * n))
  }
  return [...seen.values()].reduce((a, b) => a + b, 0)
}

// How hard a status hits at level 90, times the ATK of who sets it off
const ARTS = 1 + 89 / 196
const BODY = 1 + 89 / 392
export interface Status {
  /** times ATK */
  hits: number
  /** what the enemy takes more: of physical damage, of arts damage and of all */
  physical: number
  arts: number
  all: number
  lasts: number
}
/** What a text puts on the enemy besides its damage. */
export function statusOf(text: string, rows: Row[] = []): Status {
  const s: Status = { hits: 0, physical: 0, arts: 0, all: 0, lasts: 0 }
  const puts = (what: string): boolean =>
    rows.some((r) => new RegExp(`^(?:Forced )?(?:${what}) Duration`).test(r.label)) ||
    new RegExp(
      `(?:appl(?:y|ies|ying)|inflict(?:s|ing)?|deals?|dealing|trigger)[^.]*?\\b(?:${what})\\b`,
      'i'
    ).test(
      text
        .split(/(?<=\.)\s|\n/)
        .filter((x) => !/^(?:COMBO TRIGGER|- )/.test(x.trim()))
        .map((x) => x.replace(/^\s*(?:When|If|After|To (?:an )?enem)[^,]*,/i, ''))
        .join(' ')
    )
  if (puts('Crush')) s.hits += 1.5 * (1 + STACKS) * BODY
  if (puts('Breach')) {
    s.hits += 0.5 * (1 + STACKS) * BODY
    s.physical = 0.08 + 0.04 * STACKS
    s.lasts = 15
  }
  if (puts('Lift|Knock Down|Lifts|Lifted')) s.hits += 1.2 * BODY
  // one more stack for whoever uses them
  if (puts('Lift|Lifts|Knock Down|Vulnerability')) s.hits += 0.5 * BODY
  if (puts('(?:Heat|Cryo|Electric|Nature|Arts) Infliction')) s.hits += 0.6 * 1.6 * ARTS
  // forced, it is of the first level
  if (puts('(?:Heat|Cryo|Electric|Nature|Arts) Burst')) s.hits += 1.6 * ARTS
  if (puts('Combustion')) s.hits += 0.24 * 7 * ARTS
  if (puts('Electrification')) {
    s.arts = 0.14
    s.lasts = 7
  }
  if (puts('Corrosion')) {
    s.all = 0.1
    s.lasts = Math.max(
      10,
      ...rows.filter((r) => /Corrosion Duration/.test(r.label)).map((r) => r.value)
    )
  }
  if (puts('Solidification')) s.hits += 0.5 * 2.4 * BODY
  return s
}

export type Stat =
  'atk' | 'dmg' | 'amp' | 'taken' | 'critRate' | 'critDmg' | 'res' | 'haste' | 'arts'
export interface Gain {
  stat: Stat
  amount: number
  team: boolean
  /** the kinds of damage it is for; none is all */
  kinds: string[]
  /** the part of the time it is there, where the sentence says enough */
  up: number
}
const KIND = /\b(Physical|Heat|Electric|Cryo|Nature|Arts)\b/g
const EVERY: [Stat, RegExp][] = [
  ['critDmg', /(?:Critical DMG(?: Dealt| Boost)?) \+([\d.]+)%/],
  ['critRate', /Critical Rate(?: Boost)? \+([\d.]+)%/],
  ['atk', /\bATK \+([\d.]+)%/],
  ['taken', /DMG Taken \+([\d.]+)%|takes? ([\d.]+)% more|Susceptibility to[^.]*?([\d.]+)%/],
  ['dmg', /(?<!Critical )DMG Dealt \+([\d.]+)%/],
  ['amp', /([\d.]+)% (?:\w+ )?Amp\b/],
  ['taken', /(?:[Aa]ppl[^.]*?)([\d.]+)%[^.]*?Susceptibility/],
  ['res', /ignores ([\d.]+) \w+ Resistance/],
  ['haste', /([\d.]+)% Haste/],
  ['arts', /team gains Arts Intensity \+([\d.]+)/]
]
/** What a talent gives, by its sentences. */
export function readGains(text: string, points: Record<number, number> = {}): Gain[] {
  return text.split(/(?<=[.;])\s|\n/).flatMap((sentence) => {
    const out: Gain[] = []
    for (const [stat, re] of EVERY) {
      const m = re.exec(sentence)
      if (!m) continue
      // for one attack of many
      if (/next basic attack|created this way/i.test(sentence)) continue
      if (/chance of|immunity/i.test(sentence) && stat !== 'atk') continue
      const each = /reach (\d+) stacks|max stacks(?: for this effect)?: (\d+)/i.exec(text)
      const times = /Number of Arts Infliction stacks/.test(sentence)
        ? STACKS
        : each && stat !== 'res'
          ? Number(each[1] ?? each[2])
          : 1
      let amount = (Number(m[1] ?? m[2] ?? m[3]) / 100) * times
      const by =
        /for every point of [\w' ]*?(Strength|Agility|Intellect|Will)|[Ee]very point of (Intellect and Will)/.exec(
          sentence
        )
      if (by?.[1])
        amount *= points[{ Strength: 39, Agility: 40, Intellect: 41, Will: 42 }[by[1]]!] ?? 0
      else if (by) amount *= (points[41] ?? 0) + (points[42] ?? 0)
      const lasts = Number(/for (\d+(?:\.\d+)?)s/.exec(sentence)?.[1] ?? 20)
      const before = sentence.slice(0, m.index + m[0].length + 14)
      out.push({
        stat,
        amount,
        team: /team|allied|allies|target (?:takes|suffers|and suffers)|enem(?:y|ies)[^.]* (?:suffer|take)|to enemies|target[^.]*DMG Taken|to the target/i.test(
          sentence
        ),
        kinds: [...new Set([...before.matchAll(KIND)].map((k) => k[1]))].filter((k) =>
          new RegExp(`${k}(?: and \\w+)? (?:DMG|Amp|Suscept|Resist)`).test(sentence)
        ),
        up:
          (/[Ss]taggered/.test(sentence) ? 0.3 : 1) *
          (/below [\d.]+% /.test(sentence) ? 0 : 1) *
          Math.min(1, 0.4 + lasts / 25)
      })
    }
    return out
  })
}
/** How much of a team can use what is only for some kinds of damage. */
export const fits = (kinds: string[]): number =>
  kinds.length === 0 || (kinds.includes('Physical') && kinds.includes('Arts'))
    ? 1
    : kinds.includes('Arts')
      ? 0.9
      : kinds.length > 1
        ? 0.75
        : 0.6

export interface Parts {
  /** the logarithm of what it deals in a minute */
  damage: number
  /** how much harder the others hit */
  help: number
  /** what it heals and keeps off the team, in a logarithm */
  keep: number
}
/** Skill Points it has in a minute: some 8 a second are for all, and basic attacks give as many again. */
const POINTS: Record<Role, number> = { DPS: 450, Support: 200, Defender: 150 }

export function minute(o: Operator): Parts {
  const of = (kind: Skill['kind']): Skill[] => o.skills.filter((s) => s.kind === kind)
  const battle = of('battle')[0]
  const combo = of('combo')[0]
  const ultimate = of('ultimate')[0]
  const rowsOf = (s?: Skill): Row[] => s?.moves.flatMap((m) => m.rows) ?? []
  const sum = (rows: Row[], re: RegExp): number =>
    rows
      .filter((r) => re.test(r.label) && !r.percent)
      .reduce(
        (n, r) =>
          n +
          r.value *
            (/per (?:\w+ )*Stack/i.test(r.label) ? INFLICTED : 1) *
            (/^Additional ATK/.test(r.label) ? 0.5 : 1),
        0
      )
  const points = Object.fromEntries(
    Object.entries(o.attributes).map(([k, v]) => [
      k,
      v + (Number(k) === o.main ? 180 : Number(k) === o.sub ? 90 : 0)
    ])
  ) as Record<number, number>

  /** Skill Points back from a use: of the rows by stacks only the one for three counts. */
  const back = (rows: Row[]): number =>
    rows
      .filter(
        (r) =>
          /^(?!.*(?:per Target|MAX|Chance)).*SP (?:Return|Recovery)/.test(r.label) &&
          (!/Consuming (\d)/.test(r.label) || /Consuming 3/.test(r.label)) &&
          !/^Enhanced/.test(r.label)
      )
      .reduce((n, r) => {
        const all = /per SEQ|per Whirlpool/.test(r.label)
          ? 2
          : /Harass|per Picnic/.test(r.label)
            ? 4
            : 1
        return n + r.value * all
      }, 0)

  // a battle skill of more moves: the cheaper ones follow the first, the others take its place
  const main = battle?.moves[0]
  const during = (m: Move): boolean => m.rows.some((r) => /^During Ultimate/.test(r.label))
  const later = battle?.moves.slice(1).filter((m) => m.rows.length > 0 && !during(m)) ?? []
  const follow = later.filter((m) => m.cost < 100)
  const instead = later.filter((m) => m.cost >= 100)
  // half of the first move comes back; after a combo skill it is not even needed
  const returned =
    (/returns? 50 SP/.test(battle?.text ?? '') ? 50 : 0) +
    (follow.length > 0 && /next battle skill is temporarily replaced/.test(combo?.text ?? '')
      ? 35
      : 0)
  // "DMG Multiplier is increased to 1.5 times the original", of the last move
  const stronger = Number(
    /Multiplier is increased to ([\d.]+) times/.exec(o.talents.join(' '))?.[1] ?? 1
  )
  const cost = Math.max(
    40,
    Math.max(main?.cost ?? 100, 25) +
      follow.reduce((n, m) => n + m.cost, 0) -
      returned -
      (o.role === 'DPS' ? back(rowsOf(battle)) : 0)
  )
  const lasts = (rows: Row[]): number =>
    Math.max(0, ...rows.filter((r) => /Duration/.test(r.label)).map((r) => r.value))
  let battles = POINTS[o.role] / cost
  // what stays for a minute is not cast again
  if (o.role !== 'DPS' && lasts(rowsOf(battle)) >= 30)
    battles = Math.min(battles, 60 / lasts(rowsOf(battle)) + 0.5)
  const combos = (60 / Math.max(9, (combo?.moves[0]?.cooldown ?? 20) + 2)) * 0.85

  // Ultimate Energy: 6.5 from every battle skill of the team, and what its own skills give
  const charge = (s?: Skill): number =>
    sum(
      rowsOf(s).filter((r) => !/Hitting [23]|EQ 2/.test(r.label)),
      /Ultimate Energy/
    )
  const alone = /can only gain Ultimate Energy from (?:her|his) own/.test(ultimate?.text ?? '')
  const strikes = o.id === 'chr_0030_zhuangfy' ? 5 : o.id === 'chr_0034_typhoea' ? 4 : 1
  const energy = (alone ? 0 : 8 * 6.5) + battles * charge(battle) * strikes + combos * charge(combo)
  const ultimates = Math.min(2.4, (energy * 1.2) / Math.max(60, ultimate?.moves[0]?.cost ?? 100))

  // an ultimate with a time of its own changes the basic attacks, and the skills with it
  const window = rowsOf(ultimate).find((r) => r.label === 'Duration (s)')?.value ?? 0
  const chain = (ultimate?.moves.slice(1) ?? []).flatMap((m) =>
    m.rows.filter((r) => /BATK/.test(r.label) && r.percent)
  )
  const inside = battle?.moves.filter(during) ?? []
  const plus = MORE[o.id] ?? {}
  const basics = strikeOf(
    o.id,
    (of('basic')[0]?.moves ?? [])
      .flatMap((m) => m.rows)
      .filter((r) => !/Finisher|Dive/i.test(r.label)),
    ''
  )

  const bStatus = statusOf(battle?.text ?? '', rowsOf(battle))
  const cStatus = statusOf(combo?.text ?? '', rowsOf(combo))
  const uStatus = statusOf(ultimate?.text ?? '', rowsOf(ultimate))
  const first = strikeOf(o.id, main?.rows ?? [], battle?.text ?? '')
  const other = Math.max(0, ...instead.map((m) => strikeOf(o.id, m.rows, battle!.text)))
  const swaps = other > first ? Math.min(battles, combos) : 0
  const inBattle =
    (battles - swaps) * first +
    swaps * other +
    battles *
      (follow.reduce(
        (n, m, i) =>
          n + strikeOf(o.id, m.rows, battle!.text) * (i === follow.length - 1 ? stronger : 1),
        0
      ) +
        bStatus.hits +
        (plus.battle ?? 0))
  const inCombo =
    combos *
    ((combo?.moves ?? [])
      .filter((m) => !m.rows.some((r) => /^During Ultimate|Hunter Pursuit/.test(r.label)))
      .reduce((n, m) => n + strikeOf(o.id, m.rows, combo!.text), 0) +
      cStatus.hits)
  const pursuit = (combo?.moves ?? [])
    .filter((m) => m.rows.some((r) => /^Hunter Pursuit/.test(r.label)))
    .reduce((n, m) => n + strikeOf(o.id, m.rows, ''), 0)
  const inUltimate =
    ultimates *
    (strikeOf(
      o.id,
      ultimate?.moves.flatMap((m) => m.rows).filter((r) => !chain.includes(r)) ?? [],
      ultimate?.text ?? '',
      'ultimate'
    ) +
      uStatus.hits +
      (plus.ultimate ?? 0) +
      pursuit +
      (chain.length
        ? (window / (chain.length * 0.85)) * chain.reduce((n, r) => n + r.value, 0) * 0.75
        : 0) +
      // two battle skills fit in it, stronger by the difference
      inside.reduce((n, m) => n + 2 * Math.max(0, strikeOf(o.id, m.rows, battle!.text) - first), 0))
  const inBasic = 5 * basics

  const talents = o.talents.flatMap((t) => readGains(t, points))
  const own = (stat: Stat): number =>
    talents
      .filter((g) => g.stat === stat && (!g.team || stat !== 'arts'))
      .reduce((n, g) => n + g.amount * g.up, 0)
  // big hits are kept for when it is there: it is worth twice its time
  const kept = (rows: Row[], uses: number): number =>
    Math.min(1, (2 * uses * Math.max(6, lasts(rows))) / 60)
  const crit = (re: RegExp): number =>
    [
      [battle, battles],
      [combo, combos],
      [ultimate, ultimates]
    ].reduce((n, [s, uses]) => {
      const rows = rowsOf(s as Skill | undefined)
      return (
        n +
        rows
          .filter((r) => re.test(r.label) && r.percent)
          .reduce((x, r) => x + r.value * (/per Stack/.test(r.label) ? 10 : 1), 0) *
          kept(rows, uses as number)
      )
    }, 0)

  const attack =
    (o.atk + 500) *
    (1.35 + own('atk')) *
    (1 + 0.005 * (points[o.main] ?? 0) + 0.002 * (points[o.sub] ?? 0))
  const rate = Math.min(1, 0.3 + own('critRate') + crit(/^Critical Rate/))
  const power =
    attack *
    (1 + rate * (0.7 + own('critDmg') + crit(/^Critical DMG/))) *
    (1.6 + own('dmg')) *
    (1.1 + own('amp')) *
    (1.1 + own('taken')) *
    (1 + own('res'))
  const damage = Math.log((inBattle + inCombo + inUltimate + inBasic) * power)

  // what the others gain
  let help = plus.team ?? 0
  const give = (stat: Stat, amount: number, kinds: string[], up: number): void => {
    const worth =
      stat === 'atk' || stat === 'dmg'
        ? amount / 1.6
        : stat === 'haste'
          ? amount * 0.4
          : stat === 'arts'
            ? amount * 0.25
            : amount
    help += worth * fits(kinds) * up
  }
  for (const g of talents) if (g.team) give(g.stat, g.amount, g.kinds, g.up * 0.8)
  for (const [s, uses] of [
    [battle, battles],
    [combo, combos],
    [ultimate, ultimates]
  ] as [Skill | undefined, number][]) {
    if (!s) continue
    const rows = rowsOf(s)
    for (const [stat, re] of [
      ['amp', /\bAmp\b/],
      ['taken', /Susceptib/],
      ['atk', /^ATK Boost/]
    ] as [Stat, RegExp][]) {
      const all = rows.filter(
        (r) =>
          re.test(r.label) &&
          r.percent &&
          !/Duration|Increase per|per (?:Intellect|Will)/.test(r.label)
      )
      if (all.length === 0) continue
      const amount =
        Math.max(
          ...all.filter((r) => !/^MAX|^Max|per Vulnerab/.test(r.label)).map((r) => r.value),
          0
        ) +
        Math.max(0, ...all.filter((r) => /^Max Bonus/.test(r.label)).map((r) => r.value)) +
        all.filter((r) => /per Vulnerab/.test(r.label)).reduce((n, r) => n + r.value * STACKS, 0)
      const grows = rows.find((r) => re.test(r.label) && /per (?:Intellect|Will)/.test(r.label))
      const cap = Math.max(
        0,
        ...all.filter((r) => /^M(?:AX|ax) (?:Amp|Suscept)/.test(r.label)).map((r) => r.value)
      )
      const most = grows
        ? Math.min(cap || 1, grows.value * points[/Will/.test(grows.label) ? 42 : 41])
        : 0
      const kinds = stat === 'atk' ? [] : kindsOf(s.text, stat === 'amp' ? 'Amp' : 'Suscept')
      give(stat, amount + most, kinds, kept(rows, uses))
    }
    const st = statusOf(s.text, rows)
    const up = Math.min(1, (2 * uses * st.lasts) / 60)
    help += st.physical * 0.7 * up + st.arts * 0.9 * up + st.all * up
    // a hundred points are one more battle skill for someone
    if (o.role !== 'DPS') help += ((uses * back(rows)) / 800) * 0.6
    if (
      /grants? (?:a |the entire team a )?Link/.test(`${s.text} ${o.talents.join(' ')}`) &&
      s !== battle
    )
      help += uses * 0.015
  }
  for (const m of o.talents.join(' ').matchAll(/Ultimate Gain Efficiency \+([\d.]+)%/g))
    help += (Number(m[1]) / 100) * 0.4

  // what it heals, and what it keeps off
  let keep = 0
  const treat = (s: Skill | undefined, uses: number): void => {
    const rows = rowsOf(s)
    const wide = /nearby operators|entire team/.test(s?.text ?? '') ? 1.6 : 1
    const by = (r: Row): number =>
      /Will/.test(r.label)
        ? points[42]
        : /Agility/.test(r.label)
          ? points[40]
          : /Defense/.test(r.label)
            ? 200
            : points[41]
    for (const r of rows) {
      if (
        r.percent ||
        !/Treatment|Base Shield|Shield Increase/.test(r.label) ||
        /Interval/.test(r.label)
      )
        continue
      const often = /Over Time|per Beat/.test(r.label) ? 6 : 1
      keep += wide * uses * often * r.value * (/Increase/.test(r.label) ? by(r) : 1)
    }
    for (const r of rows)
      if (/Protection|Shield Conversion|Weakness/.test(r.label) && r.percent)
        keep += uses * r.value * (/Conversion/.test(r.label) ? 12_000 : 900)
  }
  treat(battle, battles)
  treat(combo, combos)
  treat(ultimate, ultimates)
  for (const t of o.talents) {
    const h =
      /restores?[^[]*\[([\d.]+) ?\+ ?(\w+) ?× ?([\d.]+)\] HP|HP by \[([\d.]+) ?\+ ?(\w+) ?× ?([\d.]+)\]/.exec(
        t
      )
    if (!h || /to (?:Rossi|himself|herself)|of self/.test(t)) continue
    const attribute = { Strength: 39, Agility: 40, Intellect: 41, Will: 42 }[h[2] ?? h[5]] ?? 42
    keep += 3 * (Number(h[1] ?? h[4]) + (points[attribute] ?? 0) * Number(h[3] ?? h[6]))
  }
  return { damage, help, keep: Math.log(1 + keep / 1000) }
}
/** "applies temporary Cryo Amp and Nature Amp": the kinds a text gives more of. */
export function kindsOf(text: string, what: string): string[] {
  const kinds = [
    ...text.matchAll(new RegExp(`\\b(Physical|Heat|Electric|Cryo|Nature|Arts) ${what}`, 'g'))
  ]
  return [...new Set(kinds.map((k) => k[1]))]
}

const WEIGHTS: Record<Role, Record<keyof Parts, number>> = {
  DPS: { damage: 0.85, help: 0.15, keep: 0 },
  Support: { damage: 0.2, help: 0.65, keep: 0.15 },
  Defender: { damage: 0.2, help: 0.35, keep: 0.45 }
}

/** What moves someone up in a team and is in no number here. */
const DOUBTS: Record<string, string> = {
  chr_0004_pelica: 'Electrification on demand for a whole team is worth more than the numbers say.',
  chr_0013_aglina: 'Gathers enemies and holds them in the air: only its numbers are counted.',
  chr_0034_typhoea: 'How many Hunting Arrows are fired was counted by hand.',
  chr_0036_jsspsi: 'What the Inksoul repeats depends on the attacks of the team.',
  chr_0037_minghe: 'Depends on how many Sunderizations are set off, and by whom.'
}

export function rankEf(texts: string[]): Scored[] {
  const all = operatorsIn(texts).map((o) => ({ o, parts: minute(o) }))
  const keys = ['damage', 'help', 'keep'] as const
  return all.map(({ o, parts }): Scored => {
    const same = all.filter((x) => x.o.role === o.role)
    const score = keys.reduce((total, k) => {
      const list = same.map((x) => x.parts[k])
      const mean = list.reduce((a, b) => a + b, 0) / list.length
      const wide = Math.sqrt(list.reduce((a, b) => a + (b - mean) ** 2, 0) / list.length) || 1
      return total + (WEIGHTS[o.role][k] * (parts[k] - mean)) / wide
    }, 0)
    return {
      id: o.id,
      name: o.name,
      mode: o.role,
      score,
      ...(DOUBTS[o.id] && { doubt: DOUBTS[o.id] })
    }
  })
}
