import type { Scored } from './calculated'

// Zenless Zone Zero: a minute of a fight in a team, with the numbers of the skills at level 12 and what the texts of the
// passives say. The data has no times: the Decibels a skill gives go with how long it takes.

interface Row {
  DamagePercentage: number
  DamagePercentageGrowth: number
  StunRatio: number
  StunRatioGrowth: number
  SpRecovery: number
  FeverRecovery: number
  AttributeInfliction: number
}
type Kind = 'basic' | 'dodge' | 'special' | 'chain' | 'assist'
export interface Agent {
  id: string
  attribute: string
  specialty: string
  stats: Record<string, number>
  promotionStats: Record<string, number>[]
  coreStats: Record<string, number>[]
  skillParams: Record<Kind, Record<string, Row[]>>
}
type Lines = string | Record<string, unknown> | unknown[]
export interface Words {
  name: string
  core?: { desc: Lines }
  ability?: { desc: Lines }
  potential?: { desc?: Lines }
  basic?: Record<string, { name: string; desc: Lines; params: string[] }>
  dodge?: Words['basic']
  special?: Words['basic']
  chain?: Words['basic']
  assist?: Words['basic']
}

/** Text without its marks, and with its sums done, for skills at level 12: "{CAL:18*10,1,2}" is 180. */
export function plain(text: string): string {
  return text
    .replace(/<[^>]*>/g, '')
    .replace(/\w+Level\(\d\)/g, '12')
    .replace(/\{CAL:([\d.+*/() -]+)(?:,(\d+))?[^}]*\}/g, (_, sum: string, times = '1') =>
      String(Math.round(sumOf(sum) * Number(times) * 100) / 100)
    )
    .replace(/(\d),(?=\d{3}\b)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}
/** A sum with + and * and brackets, as the texts have them. */
function sumOf(text: string): number {
  let rest = text.replace(/\s/g, '')
  while (rest.includes('(')) {
    const inner = rest.replace(/\(([^()]*)\)/, (_, s: string) => String(sumOf(s)))
    if (inner === rest) return NaN
    rest = inner
  }
  const value = rest
    .split('+')
    .flatMap((part) => part.split(/(?<=\d)-/).map((x, i) => [x, i > 0 ? -1 : 1] as const))
    .reduce((all, [part, sign]) => {
      const n = part
        .split('*')
        .map((f) =>
          f
            .split('/')
            .map(Number)
            .reduce((a, b) => a / b)
        )
        .reduce((a, b) => a * b, 1)
      return all + sign * n
    }, 0)
  return value
}

const STATS = [
  ['stunned', /Stun DMG Multiplier/],
  ['critDmg', /CRIT DMG|Laceration DMG/],
  ['critRate', /CRIT Rate/],
  [
    'disorder',
    /Disorder DMG|multiplier of Disorder|Anomaly DMG|Abloom DMG|Assault DMG|Corruption DMG|Shock DMG|Burn DMG/
  ],
  ['buildup', /Anomaly Buildup/],
  ['proficiency', /Anomaly Proficiency/],
  ['mastery', /Anomaly Mastery/],
  ['res', /\bRES\b/],
  ['def', /\bDEF\b/],
  ['pen', /PEN Ratio/],
  ['daze', /\bDaze\b/],
  ['impact', /\bImpact\b/],
  ['sheer', /Sheer Force/],
  ['energy', /Energy (?:Regen|Generation)/],
  ['atk', /\bATK\b/],
  ['dmg', /\bDMG\b|damage they take/]
] as const
type Stat = (typeof STATS)[number][0]
const TAGS = [
  ['basic', /Basic Attack|Dash Attack|Dodge Counter/],
  ['ex', /EX Special/],
  ['chain', /Chain Attack/],
  ['ult', /Ultimate/],
  ['after', /Aftershock/]
] as const
type Tag = (typeof TAGS)[number][0]

export interface Gain {
  stat: Stat
  /** a part of one with a %, otherwise points */
  amount: number
  percent: boolean
  team: boolean
  /** only for these skills */
  tags: Tag[]
  /** only for some elements */
  narrow: boolean
}
export interface Strike {
  /** times ATK, in a minute */
  times: number
}

const TEAM =
  /squad|all units|all agents|shield bearer|incoming character|other characters?|target's|the target|the enem|enemy's|enemies|they take|allies|Vanguard (?:gains|simultaneously)|the next Agent|that character/i

const NAME = "[A-Z][\\w'’-]+(?: (?:(?:of|the|in|by|&|and) )?[A-Z][\\w'’-]+)*!?"
const GIVEN = new RegExp(
  `(?:squad members?|squad|[Aa]gents?|[Cc]haracters?|[Vv]anguard|allies|enem(?:y|ies)|targets?|attacks)\\b[^.]*?(?:gains?|receives?|suffers?|enters?|afflicted with|affected by|with|under)(?: \\d+)?(?: (?:the|a|an))?(?: stacks? of)? (${NAME})`,
  'g'
)
const APPLIED = new RegExp(
  `\\bappl(?:y|ies|ying)(?: \\d+)?(?: (?:the|a|an))?(?: stacks? of)? (${NAME})`,
  'g'
)
const USUAL =
  /^(?:Basic|Special|EX|Chain|Ultimate|Quick|Dodge|Dash|Defensive|Assist|Attribute|Anomaly|Physical|Fire|Ice|Ether|Electric|Wind|DMG|ATK|CRIT|DEF|HP|Energy|Stun|Attack|Support|Rupture|When|While|If|After|Upon)\b/
/** Effects the team or the enemy has: later sentences only say the name. */
const sharedIn = (text: string): string[] =>
  [...text.matchAll(GIVEN), ...text.matchAll(APPLIED)]
    .map((m) => m[1])
    .filter((n) => !USUAL.test(n) && n.length > 4)
const timesIn = (text: string): number =>
  Number(
    /(?:stack(?:ing|s)?|up to|maximum of) (?:up to |a maximum of |a max of )?(\d+) (?:times|stacks)/i.exec(
      text
    )?.[1] ?? 1
  )
/** How often what a sentence gives adds up: said in it, or where the effect was first named. */
function stacksOf(sentence: string, whole: string, last: number): number {
  const here = timesIn(sentence)
  if (here > 1) return Math.min(30, here)
  const each = /each stack(?: of (NAME))?/i.source.replace('NAME', NAME)
  const found = new RegExp(each.replace('each', '[Ee]ach')).exec(sentence)
  if (!found) return 1
  if (!found[1]) return Math.min(30, last)
  const at = whole.indexOf(found[1])
  return Math.min(30, timesIn(whole.slice(at)))
}

export interface Reader {
  /** the agent's own name */
  self?: string
  /** it is there for the others: what has no owner is for them */
  helper?: boolean
  /** all its texts: an effect may be explained in another one */
  kit?: string
}
/** What a passage gives, by its sentences. */
export function readGains(
  text: string,
  { self = '-', helper = false, kit = '' }: Reader = {}
): { gains: Gain[]; strikes: Strike[] } {
  const gains: Gain[] = []
  const strikes: Strike[] = []
  const whole = plain(text)
  const all = kit || whole
  const names = sharedIn(all)
  let last = 1
  let spoken: (typeof STATS)[number] | undefined
  const own = new RegExp(`\\b(?:her|his|she|he)\\b|${self}`, 'i')
  let before = false
  for (const sentence of whole.split(/(?<=[.;:])\s+(?=[A-Z])/)) {
    const shared =
      names.some((n) => !n.includes(self) && sentence.includes(n)) ||
      (before && /^(?:The|This) (?:increase|effect|buff)/.test(sentence))
    before = shared || (TEAM.test(sentence) && !/^When (?:any|another|other)/.test(sentence))
    const often = Number(/\bevery ([\d.]+)s/i.exec(sentence)?.[1] ?? 0)
    const strike =
      /(?:DMG equal to|dealing|deals?) (\d+(?:\.\d+)?)% of (?:\S+ (?:& \S+ )?)?ATK|DMG equal to (\d+(?:\.\d+)?)% of/i.exec(
        sentence
      )
    if (strike) {
      strikes.push({
        times: (Number(strike[1] ?? strike[2]) / 100) * Math.min(30, often > 0 ? 45 / often : 5)
      })
      continue
    }
    // it is about one attack and no more
    if (/^This DMG/.test(sentence)) continue
    if (/\bcost|max(?:imum)? Decibel/i.test(sentence)) continue
    const stacks = stacksOf(sentence, all, last)
    if (timesIn(sentence) > 1) last = timesIn(sentence)
    const stunned = /stunned/i.test(sentence) && !/Stun DMG Multiplier/.test(sentence) ? 0.4 : 1
    const lasts = Number(/(?:for|lasting(?: for)?) (\d+(?:\.\d+)?)s/i.exec(sentence)?.[1] ?? 20)
    const up = stunned * (lasts < 5 ? 0.6 : 0.9)
    const seen = new Set<string>()
    // with one number there is one thing it gives, however long the list of what it is for
    const one =
      (sentence.match(/\d+(?:\.\d+)?%/g) ?? []).length === 1 &&
      (sentence.match(/\bby (?:an additional )?\d/g) ?? []).length < 2
    const clauses = one
      ? [sentence]
      : sentence.split(
          /, (?!up to|to a max|with a max|stacking|equal to|based on)|; | and (?=(?:the|all|her|his|their|DMG|CRIT|increas|Impact|its|Anomaly|Fire|Ice)\b)/
        )
    for (const part of clauses) {
      // what it grows with is not what grows
      const clause = part
        .replace(/(?:for )?\b(?:every|each) .*?(?=,| increas|$)/i, (m) =>
          /stack/i.test(m) ? m : ''
        )
        .replace(
          /(\d%) of (?:[^,.]*? )??(?:initial )?(?:ATK|CRIT Rate|CRIT DMG|DEF|Max HP|Impact)\b/,
          /ignor/i.test(part) ? '$&' : '$1'
        )
      const topic = STATS.find(([, re]) => re.test(clause))
      if (topic && !/\d/.test(clause)) spoken = topic
      if (!/increas|reduc|ignor|gain|more|additional|boost|further|provid|by \d/i.test(clause))
        continue
      if (
        /\b(?:every|each) (?:point|additional|excess|1\b|0\.|\d+%)/i.test(part) &&
        !/max|up to/i.test(sentence)
      )
        continue
      const named = STATS.find(([, re]) => re.test(clause))
      // "ATK is increased. The increase is equal to 35%": what it is was said just before
      const stat =
        named ?? (/^The (?:increase|bonus)|original value/.test(clause) ? spoken : undefined)
      if (!stat) continue
      // shields and healing are worked out from a stat, and less of the damage taken is not more dealt
      if (/\b(?:Shield|heals?|restores?)\b/.test(clause) && !/increas/i.test(clause)) continue
      if (
        stat[0] === 'dmg' &&
        /DMG (?:taken|received|he takes|she takes)|less DMG|DMG [^,]*reduc|reduc[^,]* DMG/i.test(
          clause
        )
      )
        continue
      const said =
        /(?:by|to|ignores?|additional|extra|deals?|gains?|of|is) (?:an additional |a |up to )?(\d+(?:\.\d+)?)(%?)/i.exec(
          clause
        ) ?? /(\d+(?:\.\d+)?)(%)/.exec(clause)
      if (!said) continue
      let amount = Number(said[1])
      let percent = said[2] === '%'
      const top = [
        ...sentence.matchAll(
          /(?:up to|max(?:imum)?(?: \w+){0,3} of|cannot exceed|capped at) (?:a (?:total )?(?:max(?:imum)?)[^\d.]{0,40})?(\d+(?:\.\d+)?)(?!\.?\d)(%?)(?! ?(?:times|stacks|points of|s\b))/gi
        )
      ].at(-1)
      if (top && sentence.indexOf(part) <= (top.index ?? 0)) {
        const flat = top[2] !== '%'
        // a share of another number has its limit in points
        if (flat ? !/%/.test(top[0]) && Number(top[1]) >= 100 : percent) {
          amount = Number(top[1])
          percent = !flat
        }
      } else if (stacks > 1 && amount * stacks <= (percent ? 120 : 3000)) amount *= stacks
      // "20%, and with more ATK up to 30% more"
      if (/additional increase of/i.test(sentence) && percent && Number(said[1]) !== amount)
        amount += Number(said[1])
      // "to 125% of the original value"
      if (percent && /to \d+% of (?:the|its) original/i.test(clause)) amount -= 100
      if (percent) amount /= 100
      // it is there when the enemy is not stunned too, which is most of the time
      if (stat[0] === 'stunned' && /even if the target (?:isn't|is not) stunned/i.test(whole))
        amount *= 2
      // Disorder is already some 800% of ATK
      if (/multiplier|ratio/i.test(clause) && stat[0] === 'disorder') amount /= 8
      if (stat[0] === 'res' && /Buildup/.test(clause)) continue
      if (percent && amount > 3.5) continue
      // when it happens is not what it is for
      const at = clause.search(stat[1])
      const what = /^(?:When|After|While|Upon|If|With|During)\b/.test(clause)
        ? clause.slice(clause.slice(0, Math.max(0, at)).lastIndexOf(', ') + 1)
        : clause
      const everyone = /squad|all units|units accumulate|agents\b/i
      const team =
        stat[0] === 'buildup' || /ignor/i.test(clause)
          ? // to get past a part of the DEF is the agent's own, to take it away is for all
            shared || everyone.test(clause) || (/RES/.test(clause) && !/ignor/i.test(clause))
          : shared ||
            (helper && !own.test(clause) && stat[0] !== 'daze' && stat[0] !== 'impact') ||
            TEAM.test(what) ||
            (everyone.test(sentence) && !/^(?:.*\b(?:her|his) )/i.test(clause))
      const key = `${stat[0]}|${team}`
      if (seen.has(key)) continue
      seen.add(key)
      const about =
        /(?:that attack|the skill)'s/i.test(clause) || stat[0] === 'daze' || stat[0] === 'buildup'
          ? sentence
          : what
      const lasting = about === sentence && /(?:for|lasting) \d/.test(sentence)
      const tags = lasting
        ? []
        : TAGS.filter(([, re]) => re.test(about) && /DMG|CRIT|Daze|Buildup/.test(clause)).map(
            ([t]) => t
          )
      gains.push({
        stat: stat[0],
        amount: amount * up,
        percent,
        team,
        tags,
        narrow:
          /\b(?:Fire|Ice|Electric|Ether|Physical|Wind|Frost|Corruption|Shock|Aftershock|Abloom)\b/.test(
            what
          )
      })
    }
  }
  return { gains, strikes }
}
/** A line is a text, or itself has lines. */
const flat = (l: unknown): string =>
  typeof l === 'string' ? l : l && typeof l === 'object' ? Object.values(l).map(flat).join(' ') : ''
const linesOf = (l?: Lines): string[] =>
  typeof l === 'string' ? [l] : l ? Object.values(l).map(flat) : []

interface Move {
  times: number
  daze: number
  fever: number
  buildup: number
}
/** The hits of a skill one after the other; of its charges and variants only the strongest. */
export function moveOf(rows: Row[], params: string[]): Move {
  const names = params.filter((p) => !/Cost|Consum|Recover|Multiplier|Defensive|Gained/i.test(p))
  const all = rows.map((r, i) => ({
    name: names[i] ?? '',
    times: r.DamagePercentage + 11 * r.DamagePercentageGrowth,
    daze: r.StunRatio + 11 * r.StunRatioGrowth,
    fever: r.FeverRecovery,
    buildup: r.AttributeInfliction
  }))
  const other = (n: string): boolean =>
    /Level|Charge|Maximum|Perfect|ALT|Enhanced|Total|One|Two|Three/i.test(n)
  const strongest = all.filter((x) => other(x.name)).sort((a, b) => b.times - a.times)[0]
  const used = [...all.filter((x) => !other(x.name)), ...(strongest ? [strongest] : [])]
  const add = (k: 'times' | 'daze' | 'fever' | 'buildup'): number =>
    used.reduce((s, x) => s + x[k], 0)
  return { times: add('times'), daze: add('daze'), fever: add('fever'), buildup: add('buildup') }
}

/** Decibels a second of attacks gives. */
const A_SECOND = 2270
/** Seconds on the field in a minute, by what the agent is for. */
const FIELD: Record<string, number> = { stun: 18, support: 10, defense: 12 }
/** What an anomaly deals, times ATK, before the Anomaly Proficiency. */
const ANOMALY: Record<string, number> = {
  physical: 7.13,
  ice: 5,
  fire: 10,
  electric: 12.5,
  ether: 12.5,
  wind: 10
}
const ENEMY = { def: 872, level: 794, gauge: 3000 }
const defended = (less: number): number =>
  ENEMY.level / (ENEMY.level + ENEMY.def * Math.max(0, 1 - less))

/** Anomalies set off again by the kit itself, each with a rule of its own. */
const AGAIN = /Abloom|Polarity Assault|Luminize|Vortex|Refringe/

export interface Parts {
  damage: number
  daze: number
  help: number
}

/** How much more one who attacks deals with these: with 3000 ATK, 60% DMG and 70% CRIT Rate. */
export function helpOf(gains: Gain[]): number {
  const sum = new Map<Stat, number>()
  let flat = 0
  for (const g of gains.filter((x) => x.team)) {
    const part = g.narrow || g.tags.length ? 0.55 : 1
    if (g.stat === 'atk' && !g.percent) flat += g.amount * part
    else if (g.percent) sum.set(g.stat, (sum.get(g.stat) ?? 0) + g.amount * part)
    else if (g.stat === 'proficiency')
      sum.set('disorder', (sum.get('disorder') ?? 0) + (g.amount / 400) * part)
    else if (g.stat === 'sheer') flat += g.amount * 0.7
  }
  const s = (k: Stat): number => Math.min(1.2, sum.get(k) ?? 0)
  return (
    (1 + flat / 3000 + s('atk') * 0.55) *
      (1 + s('dmg') / 1.6) *
      (1 + (0.7 * s('critDmg') + 1.3 * s('critRate')) / 2) *
      (defended(Math.min(0.9, s('def') + s('pen') * 0.8)) / defended(0)) *
      (1 + s('res')) *
      (1 + (0.55 * s('stunned')) / 1.75) *
      (1 + 0.35 * s('disorder')) *
      (1 + 0.25 * s('buildup')) -
    1
  )
}

export function fight(a: Agent, w: Words): Parts {
  const top = (k: string): number =>
    a.stats[`${k}_base`] +
    59 * a.stats[`${k}_growth`] +
    (a.promotionStats.at(-1)?.[k] ?? 0) +
    (a.coreStats.at(-1)?.[k] ?? 0)
  const core = (k: string): number => a.coreStats.at(-1)?.[k] ?? 0
  const kinds = ['basic', 'dodge', 'special', 'chain', 'assist'] as const
  const reader = {
    self: w.name.split(' ')[0],
    helper: FIELD[a.specialty] !== undefined,
    kit: plain(flat([w.core, w.ability, w.potential, ...kinds.map((k) => w[k])]))
  }
  const own = [
    linesOf(w.core?.desc).at(-1) ?? '',
    ...linesOf(w.ability?.desc),
    linesOf(w.potential?.desc).at(-1) ?? ''
  ]
  const read = own.map((t) => readGains(t, reader))
  const inSkills = kinds.flatMap((k) =>
    Object.values(w[k] ?? {}).map((s) => readGains(linesOf(s.desc).join(' '), reader))
  )
  const gains = [
    ...read.flatMap((r) => r.gains),
    ...inSkills.flatMap((r) =>
      r.gains.map((g) => ({ ...g, amount: g.amount * (g.team ? 0.85 : 0.6) }))
    )
  ]
  const strikes = [...read, ...inSkills].flatMap((r) => r.strikes)

  const moves = (k: Kind): [string, Move][] =>
    Object.entries(a.skillParams[k] ?? {})
      .filter(([, rows]) => rows.length > 0)
      .map(([key, rows]) => [key, moveOf(rows, w[k]?.[key]?.params ?? [])])
  const by = (list: [string, Move][]): [string, Move][] =>
    [...list].sort((x, y) => y[1].times - x[1].times)
  const words = kinds.flatMap((k) => Object.values(w[k] ?? {}).flatMap((s) => s.params)).join(' ')
  const played: [Tag | 'other', Move, number][] = []

  const ults = by(moves('chain').filter(([k]) => /ultimate/i.test(k)))
  const chains = by(moves('chain').filter(([k]) => !/ultimate/i.test(k)))
  ults.slice(0, 2).forEach(([, m], i) => played.push(['ult', m, i === 0 ? 1 : 0.6]))
  if (chains[0]) played.push(['chain', chains[0][1], 3])
  const ex = by(moves('special').filter(([k]) => /^EX/i.test(k)))
  const regen = (a.stats.enerRegen ?? 1.2) + core('enerRegen')
  const energy = 60 * regen * (1 + 0.5 * mine('energy')) + 50
  // Adrenaline comes faster than Energy, and two costs are two parts of one skill
  const cost = /Follow-Up Energy Cost/i.test(words) ? 80 : 60
  const uses = /Adrenaline/i.test(words) || !a.stats.enerRegen ? 4 : energy / cost
  if (ex[0]) played.push(['ex', ex[0][1], uses])
  ex.slice(1, 4).forEach(([, m]) => played.push(['ex', m, 1]))
  const assists = by(moves('assist').filter(([k]) => /follow/i.test(k)))
  if (assists[0]) played.push(['other', assists[0][1], 1.5])
  // some go on attacking while another one is on the field
  const away = /off-field|inactive|not the currently active|other squad members? hits? /i.test(
    reader.kit
  )
    ? 8
    : 0
  // the rest of the time on the field goes to basic attacks: the usual ones, and the best there are for a part of it
  const busy =
    3 + played.reduce((s, [t, m, n]) => s + (t === 'ult' ? 0 : (m.fever * n) / A_SECOND), 0) * 0.45
  const left = Math.max(5, (FIELD[a.specialty] ?? 38) + away - busy)
  const basics = moves('basic').filter(([, m]) => m.times > 0 && m.fever > 0)
  if (basics[0]) {
    const rate = ([, m]: [string, Move]): number => m.times / m.fever
    const best = basics.reduce((x, y) => (rate(y) > rate(x) ? y : x))
    for (const [[, m], part] of [
      [basics[0], 0.6],
      [best, 0.4]
    ] as const)
      // what is far better than the usual can not be done all the time
      played.push([
        'basic',
        m,
        ((left * part * A_SECOND) / m.fever) * Math.min(1, (3.5 * rate(basics[0])) / rate(['', m]))
      ])
  }

  function mine(stat: Stat, tag?: Tag | 'other'): number {
    return gains
      .filter((g) => g.stat === stat && (g.percent || stat === 'proficiency'))
      .filter((g) => g.tags.length === 0 || (tag !== undefined && g.tags.includes(tag as Tag)))
      .reduce((s, g) => s + g.amount, 0)
  }
  const points = (stat: Stat): number =>
    gains.filter((g) => g.stat === stat && !g.percent).reduce((s, g) => s + g.amount, 0)
  const helps = FIELD[a.specialty] !== undefined
  const anomalous = a.specialty === 'anomaly'
  const atk =
    (top('atk') + 713) * (1.6 + Math.min(1, mine('atk'))) + 316 + Math.min(2000, points('atk'))
  const hp = top('hp') * 1.6 + 2200
  const force =
    a.specialty === 'rupture'
      ? (0.3 * atk + 0.1 * hp + Math.min(900, points('sheer'))) / defended(0)
      : atk
  const luck = (tag: Tag | 'other'): number => {
    // points of CRIT Rate there are too many of go into CRIT DMG
    const rate = 0.05 + core('crit_') + mine('critRate', tag)
    const spare = anomalous ? 0.35 : 0.75
    const damage = 0.5 + core('crit_dmg_') + mine('critDmg', tag)
    // Laceration is checked again with what is over 100%
    const sure = a.specialty === 'armorer' ? 2 : 1
    let best = 0
    for (let part = 0; part <= 1.001; part += 0.1)
      best = Math.max(best, Math.min(sure, rate + spare * part) * (damage + 2 * spare * (1 - part)))
    return 1 + best
  }
  const still =
    defended(Math.min(0.9, mine('def') + mine('pen'))) *
    (1 + mine('res')) *
    (1 + 0.55 * (0.5 + mine('stunned')))
  const bonus = (tag: Tag | 'other'): number => 1.4 + Math.min(2.5, mine('dmg', tag))
  let damage = 0
  // one agent builds up something else, whose numbers the files do not have: it is taken to be as much as others do
  const hidden = anomalous && played.every(([, m]) => m.buildup === 0)
  let daze = 0
  let buildup = 0
  for (const [tag, m, n] of played) {
    damage += m.times * n * force * bonus(tag) * luck(tag)
    daze += m.daze * n * (1 + mine('daze', tag))
    buildup += (m.buildup || (hidden ? m.fever * 0.03 : 0)) * n * (1 + mine('buildup', tag))
  }
  damage += strikes.reduce((s, x) => s + x.times, 0) * force * bonus('other') * luck('other')
  const proficiency =
    (a.stats.anomProf ?? 90) +
    core('anomProf') +
    (anomalous ? 220 : 30) +
    Math.min(200, points('proficiency'))
  const mastery = ((a.stats.anomMas ?? 90) + core('anomMas')) * (anomalous ? 1.3 : 1)
  const often = (buildup * (mastery / 100)) / ENEMY.gauge
  // anomalies set off again by the kit itself
  const again = AGAIN.test(reader.kit) ? 0.6 : 0
  const anomaly =
    often *
    (proficiency / 100) *
    2 *
    atk *
    ((ANOMALY[a.attribute] ?? 9) * (1 + again) + (anomalous ? 6 : 2)) *
    (1 + mine('disorder')) *
    bonus('other')
  damage = (damage + anomaly) * still

  const impact =
    ((a.stats.impact ?? 90) + core('impact')) * (1 + (a.specialty === 'stun' ? 0.3 : 0)) +
    Math.min(100, points('impact'))
  return {
    damage: Math.log(damage),
    daze: Math.log(daze * (impact / 100) * (1 + mine('impact'))),
    help: helps || gains.some((g) => g.team) ? helpOf(gains) : 0
  }
}

const MODES: Record<string, { mode: string; weights: Record<keyof Parts, number> }> = {
  stun: { mode: 'Stun', weights: { damage: 0.25, daze: 0.35, help: 0.4 } },
  support: { mode: 'Support', weights: { damage: 0.15, daze: 0.05, help: 0.8 } },
  defense: { mode: 'Support', weights: { damage: 0.15, daze: 0.05, help: 0.8 } }
}
const DPS = { mode: 'DPS', weights: { damage: 0.85, daze: 0, help: 0.15 } }

/** The texts follow the numbers, in the order of the agents there. */
export function rankZzz([numbers, ...texts]: string[]): Scored[] {
  const agents = Object.values((JSON.parse(numbers) as { char: Record<string, Agent> }).char)
  const all = agents.map((a, i) => {
    const w = JSON.parse(texts[i]) as Words
    return { a, w, parts: fight(a, w), ...(MODES[a.specialty] ?? DPS) }
  })
  const keys = ['damage', 'daze', 'help'] as const
  return all.map(({ a, w, parts, mode, weights }): Scored => {
    const same = all.filter((x) => x.mode === mode)
    const score = keys.reduce((sum, k) => {
      const list = same.map((x) => x.parts[k])
      const mean = list.reduce((x, y) => x + y, 0) / list.length
      const wide = Math.sqrt(list.reduce((x, y) => x + (y - mean) ** 2, 0) / list.length) || 1
      return sum + (weights[k] * (parts[k] - mean)) / wide
    }, 0)
    const own = ['anomaly', 'armorer'].includes(a.specialty)
    return {
      id: a.id,
      name: w.name,
      mode,
      score,
      ...(own &&
        (a.specialty === 'armorer' ||
          AGAIN.test(flat([w.core, w.ability, w.special, w.basic]))) && {
          doubt: 'It has a kind of damage with rules of its own, counted as an average.'
        })
    }
  })
}
export const zzzTexts = (numbers: string, base: string): string[] =>
  Object.keys((JSON.parse(numbers) as { char: Record<string, Agent> }).char).map(
    (key) => `${base}char_${key}_gen.json`
  )
