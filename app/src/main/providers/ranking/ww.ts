import type { Scored } from './calculated'

// Wuthering Waves: one turn of a team of three, some 25 seconds, with the skills at level 10 and no Resonance Chain.
// The data has no times: a longer hit is taken to need longer.

interface Attribute {
  name: string
  values: string[]
}
interface Hit {
  damageType: string
  kind: string
  scaling: string
  mv: number[]
}
export interface Skill {
  name: string
  type: string
  description: { en: string }
  attributes: Attribute[]
  hits: Hit[]
}
export interface Person {
  id: number
  slug: string
  name: string
  element: string
  rarity: number
  base: { atk: number; hp: number; def: number }
}

/** "24.50%*4+97.98%" is 195.98, and a flat part stands on its own: "1313+5.97%". */
export function sumOf(value: string): { percent: number; flat: number } {
  let percent = 0
  let flat = 0
  for (const part of value.split('+')) {
    const n = part
      .replace(/%/g, '')
      .split('*')
      .reduce((a, f) => a * Number(f), 1)
    if (!Number.isFinite(n)) continue
    if (part.includes('%')) percent += n
    else flat += n
  }
  return { percent, flat }
}

const STATS = [
  ['times', /DMG Multiplier/],
  ['amp', /Amplif/],
  ['critDmg', /Crit DMG/],
  ['critRate', /Crit Rate/],
  ['def', /\bDEF\b/],
  ['res', /\bRES\b/],
  ['atk', /\bATK\b/],
  ['dmg', /\bDMG\b|damage/]
] as const
type Stat = (typeof STATS)[number][0]
export interface Buff {
  stat: Stat
  /** a part of one with a %, otherwise points */
  amount: number
  percent: boolean
  team: boolean
  /** how many attackers have a use for it: 1 for all */
  fits: number
  /** what it is said about */
  about: string
  /** the part of the text it is in, by its title */
  section: string
  /** the skill it is in */
  skill: string
  /** it is there only in one of two ways to play the character */
  way?: string
}

const TEAM =
  /in the team|on the team|party members?|team members?|incoming Resonator|next Resonator|active Resonator|nearby Resonators?|receiving Resonator|healed Resonator|(?:that|this|the|[Aa]ll|for|have|with this effect,) Resonators?\b|Resonators (?:who|with|on)|\bthey (?:also )?gain|\btheir DMG|grants them|Resonators' attacks|[Tt]argets?(?:'|’s)? (?:DEF|RES)|targets take|RES of|to targets near/
/** Damage of an effect on the enemy, not of an attack. */
const STATUS =
  /(?:Frazzle|Erosion|Electro Flare|Fusion Burst|Havoc Bane|Glacio Chafe|Glacio Bite|Hack|Tune \w+)(?: DMG| on\b| triggered)/
const ODD =
  /Echo Skill|Coordinated|Frazzle|Erosion|Electro Flare|Fusion Burst|Havoc Bane|Glacio Chafe|Hack|Unison|Tune|Overlord/
/** A sentence loses the dots that do not end it. */
export const plain = (text: string): string =>
  text
    .replace(/Crit\. ?/g, 'Crit ')
    .replace(/(\d),(?=\d{3}\b)/g, '$1')
    .replace(/[ \t]+/g, ' ')

const timesIn = (text: string): number =>
  Number(
    /(?:stack(?:s|ing|able)?|triggered|hold)?(?: for)? ?up to (?:a maximum of )?(\d+) (?:times|stacks?|\w+ of)|[Ss]tacks up to (\d+)|for the first (\d+) stacks/
      .exec(text)
      ?.slice(1)
      .find(Boolean) ?? 1
  )
/** The same thing told twice: in the skill, and again where it is explained. */
function twice(a: Buff, b: Buff): boolean {
  const kind = (k: Stat): string => (k === 'amp' ? 'dmg' : k)
  if (a.team !== b.team || a.way !== b.way || Math.abs(a.amount - b.amount) > 0.001) return false
  if (kind(a.stat) !== kind(b.stat)) return false
  const words = (t: string): Set<string> => new Set(t.match(/[A-Za-z']{4,}/g) ?? [])
  const [x, y] = [words(a.about), words(b.about)]
  const same = [...x].filter((w) => y.has(w)).length
  return same / Math.min(x.size, y.size) > 0.6
}

/** What the texts give, by their sentences. A number of stacks may be told elsewhere in the kit. */
export function readBuffs(
  skill: Pick<Skill, 'name' | 'description'>,
  name: string,
  kit = plain(skill.description.en)
): Buff[] {
  const out: Buff[] = []
  const first = name.split(/[ :]/)[0]
  const own = new RegExp(`\\b(?:${first}|[Hh]er|[Hh]is|[Ss]he|[Hh]e)\\b`)
  const onField = new RegExp(`(?:When|While|If) ${first}[^,.]*? is the active Resonator[^,]*,`)
  let way: string | undefined
  let shared = false
  let last = 1
  let section = ''
  for (const line of plain(skill.description.en).split(/\n+/)) {
    if (line.length < 90 && !/[.:;]$/.test(line.trim()) && !/^-/.test(line)) section = line.trim()
    for (const sentence of line.split(/(?<=[.;])\s+(?=[A-Z-])/)) {
      way = /Resonance Mode - ([A-Z]\w+(?: [A-Z]\w+)?)/.exec(sentence)?.[1] ?? way
      const said = sentence.replace(onField, '').replace(/\((?!up to)[^)]*\)/g, '')
      // when it happens is not who it is for
      const given =
        section.length > 4 &&
        new RegExp(`Resonators?[^.,]{0,40} with (?:the )?${plainName(section)}\\b`).test(kit)
      const everyone = TEAM.test(withoutWhen(said)) || (given && !own.test(withoutWhen(said)))
      const before = shared
      if (
        everyone ||
        (!/this effect/.test(said) && !/^(?:-|This|The above|Each|At|For every)/.test(said.trim()))
      )
        shared = everyone
      if (timesIn(said) > 1) last = timesIn(said)
      if (/max stacks of (?:Negative Status|Aero Erosion)|maximum stack of Aero Erosion/.test(said))
        // twice as many stacks of what goes on hurting the enemy
        out.push({
          ...blank(said, section, skill.name),
          stat: 'amp',
          amount: 0.5,
          team: true,
          fits: 0.4
        })
      if (!/\d/.test(said) || /DMG,? equal to|damage equal to|strength equal to/.test(said))
        continue
      if (/Energy Regen is increased|rates? at which|efficiency of/.test(said)) continue
      if (!/increas|Amplif|gain|grant|more|additional|ignor|reduc|enhanc/i.test(said)) continue
      const lasts = Number(/for (\d+(?:\.\d+)?)s/.exec(said)?.[1] ?? 14)
      const up = lasts < 6 ? 0.6 : lasts < 12 ? 0.85 : 1
      const each =
        /[Ee]ach stack(?: of ([A-Z][\w'-]+(?: (?:of |the )*[A-Z][\w'-]+)*))?|per stack/.exec(said)
      const at = each?.[1] ? kit.indexOf(each[1]) : -1
      const inEach = each ? (at >= 0 ? stacksOf(kit, each[1]) : last) : 1
      let growing = false
      const seen = new Set<string>()
      let amplified = false
      for (const clause of said.split(
        /, (?!up to|stacking|plus)| and (?=\d|[A-Z][a-z]+ (?:DMG|Attack|RES|Skill|Liberation|Bonus)|Crit|additional|ignore|increas)|, plus /
      )) {
        const clean = clause.replace(/for every .*?(?=,|$)/, '')
        amplified ||= /Amplif/.test(clean)
        growing ||= /[Ee]ach stack|per stack/.test(clause)
        const here = timesIn(clause) > 1 ? timesIn(clause) : timesIn(said)
        const stacks = Math.min(50, here > 1 ? here : growing ? inEach : 1)
        if (/[Ss]hield/.test(clean) && !/DMG|ATK/.test(clean)) continue
        if (clause !== said && WHEN.test(`${clause},`) && !/increas|gain|Amplif/.test(clause))
          continue
        if (/^(?:- )?(?:For|At|for) every/.test(clause) && !/gain|increas|more/.test(clause))
          continue
        if (
          /less DMG|(?:reduc|taken)[^.]*(?:DMG|damage)|(?:DMG|damage)[^.]*(?:reduc|taken by \w+ )/i.test(
            clean
          )
        ) {
          if (!/Amplif/.test(clean)) continue
        }
        const value =
          /(?:by|gains?|grants?|granting|additional|ignores?|takes?|is|deals?|extra|to|of) (?:an additional |a |up to )?(\d+(?:\.\d+)?)(%?)/.exec(
            clean
          ) ?? /(\d+(?:\.\d+)?)(%)/.exec(clean)
        if (!value) continue
        let stat =
          STATS.find(([, re]) => re.test(clean))?.[0] ?? STATS.find(([, re]) => re.test(said))?.[0]
        if (!stat) continue
        if (/Healing Bonus|Speed|Boost/.test(clean) && !/DMG|ATK/.test(clean)) continue
        // "Fusion DMG is Amplified by 20% and Resonance Skill DMG by 25%"
        if (stat === 'dmg' && amplified && !/Bonus/.test(clean)) stat = 'amp'
        // the DEF of one's own side, and less ATK for the enemy, do no damage
        if (stat === 'def' && !/ignor|reduc/i.test(clean)) continue
        if (stat === 'atk' && /reduc/i.test(clean)) continue
        const percent = value[2] === '%'
        const top = /(?:up to|maximum of) (\d+(?:\.\d+)?)(%?)(?! ?(?:times|stacks?|time))/.exec(
          clause
        )
        let amount = Number(value[1])
        if (top && (top[2] === '%') === percent) amount = Number(top[1])
        else if (top && /additional ATK|ATK/.test(clause) && !percent) amount = Number(top[1])
        else if (stacks > 1 && amount * stacks <= 200) amount *= stacks
        else if (/for every|every \d/i.test(clause)) continue
        if (!percent && (stat !== 'atk' || amount < 100)) continue
        const team =
          (everyone || (before && shared)) &&
          !/that skill|this (?:skill|attack)(?:'s| gains| deals)|(?:of|to) this|DMG taken by the targets/.test(
            clean
          ) &&
          !(own.test(clean) && !TEAM.test(clean.replace(onField, ''))) &&
          !(stat === 'def' && /ignor/.test(said) && !everyone)
        const key = `${stat}|${clean.replace(/[\d.]+/g, '')}`
        if (seen.has(key)) continue
        seen.add(key)
        const what = clean.replace(/Resonance Mode - [A-Z]\w+(?: [A-Z]\w+)?/, '')
        const buff: Buff = {
          ...blank(said, section, skill.name),
          stat,
          amount: (percent ? amount / 100 : amount) * up,
          percent,
          team,
          fits: /Coordinated/.test(what)
            ? 0.15
            : ODD.test(what)
              ? 0.4
              : ONE_KIND.test(what)
                ? 0.8
                : 1,
          ...(way && { way })
        }
        // "is increased to 40%": in place of what it was
        if (/increased to \d|instead\b/.test(clean)) {
          const was = out.findLast((b) => b.stat === stat && b.team === team && b.way === way)
          if (was) buff.amount = Math.max(0, buff.amount - was.amount)
        }
        if (!out.some((b) => twice(b, buff))) out.push(buff)
      }
    }
  }
  return out
}
const WHEN =
  /^\s*(?:- )?(?:When|While|If|After|Upon|During|Once|Within|Each time|Every time)\b[^,]*, ?/i
function withoutWhen(text: string): string {
  let rest = text
  while (WHEN.test(rest)) rest = rest.replace(WHEN, '')
  return rest
}
const plainName = (name: string): string => name.replace(/[^\w' -]/g, '.')
const ONE_KIND =
  /\b(?:Aero|Glacio|Fusion|Electro|Havoc|Spectro|Basic|Heavy|Skill|Liberation)\b[^,.]*(?:DMG|RES|Bonus)/
const blank = (about: string, section: string, skill: string): Buff => ({
  stat: 'dmg',
  amount: 0,
  percent: true,
  team: false,
  fits: 1,
  about,
  section,
  skill
})
function stacksOf(kit: string, effect: string): number {
  let most = 1
  for (let at = kit.indexOf(effect); at >= 0; at = kit.indexOf(effect, at + 1))
    most = Math.max(most, timesIn(kit.slice(at, at + 220)))
  return most
}

/** How much harder the others hit: they have 80% more ATK, 90% DMG Bonus and 70% Crit Rate of their own. */
export function helpOf(buffs: Buff[]): number {
  const s = (k: Stat): number =>
    Math.min(
      1.5,
      buffs
        .filter((b) => b.team && b.stat === k && b.percent)
        .reduce((x, b) => x + b.amount * b.fits, 0)
    )
  const points = buffs
    .filter((b) => b.team && !b.percent)
    .reduce((x, b) => x + Math.min(500, b.amount), 0)
  return (
    (1 + s('amp')) *
      (1 + s('dmg') / 1.9) *
      (1 + s('atk') / 1.9 + points / 2200) *
      (1 + (0.7 * s('critDmg') + 1.5 * s('critRate')) / 2.05) *
      (1 + s('res')) *
      (1 + s('def') / 2) -
    1
  )
}

export interface Move {
  name: string
  skill: string
  kind: string
  damageType: string
  scaling: 'ATK' | 'HP' | 'DEF'
  percent: number
  /** seconds between two uses, when the kit says it */
  cooldown: number
}
const near = (a: number, b: number): boolean => Math.abs(a - b) < 0.02
const TOP = 9
/** Every attack there is a number for, once. */
export function movesOf(skills: Skill[]): Move[] {
  const seen = new Set<string>()
  return skills.flatMap((s) => {
    const cooldowns = s.attributes.filter((a) => /Cooldown/.test(a.name))
    return s.attributes.flatMap((a): Move[] => {
      const value = a.values[TOP] ?? a.values.at(-1) ?? ''
      const first = Number(/^([\d.]+)%/.exec(value)?.[1] ?? NaN)
      const hit = s.hits.find((h) => near(h.mv[TOP] ?? h.mv.at(-1) ?? NaN, first))
      if (!hit || hit.kind !== 'Damage' || seen.has(`${s.type}|${a.name}`)) return []
      seen.add(`${s.type}|${a.name}`)
      const mine =
        cooldowns.find((c) =>
          c.name.startsWith(a.name.replace(/ (?:Base )?(?:DMG|Damage)$/, ''))
        ) ?? cooldowns.find((c) => /^(?:Skill )?Cooldown$/.test(c.name))
      return [
        {
          name: a.name.replace(/ (?:Base )?(?:DMG|Damage)$/, ''),
          skill: s.name,
          kind: s.type,
          damageType: hit.damageType,
          scaling: hit.scaling as Move['scaling'],
          percent: sumOf(value).percent,
          cooldown: Number(mine?.values[TOP] ?? mine?.values.at(-1) ?? 0) || 0
        }
      ]
    })
  })
}

type Role = 'Main DPS' | 'Sub-DPS' | 'Support'
/** The game's own marks: 1 heals and supports, 2 deals the damage, 3 is on the field for a moment. */
export function roleOf(tags: number[]): Role {
  if (tags[0] === 2) return 'Main DPS'
  // who makes one kind of damage of the next one stronger is played before it
  const forNext = tags.some((t) => t === 3 || (t >= 14 && t <= 23) || t === 31 || t === 32)
  return tags[0] === 1 && !forNext ? 'Support' : 'Sub-DPS'
}
/** Seconds on the field in a turn. */
const FIELD: Record<Role, number> = { 'Main DPS': 14, 'Sub-DPS': 7.5, Support: 5 }

export interface Parts {
  damage: number
  help: number
  heal: number
}
export function turn(p: Person, skills: Skill[], role: Role): Parts {
  const kit = plain(skills.map((s) => s.description.en).join('\n'))
  const all = skills
    .filter((s, i) => skills.findIndex((o) => o.type === s.type && o.name === s.name) === i)
    .flatMap((s) => readBuffs(s, p.name, kit))
    .filter((b, i, list) => !list.slice(0, i).some((o) => twice(o, b)))
  // of two ways to play it, the one that gives more
  const ways = [...new Set(all.flatMap((b) => b.way ?? []))]
  const inWay = (w?: string): Parts =>
    play(
      p,
      skills,
      role,
      all.filter((b) => !b.way || b.way === w)
    )
  const results = (ways.length ? ways : [undefined]).map(inWay)
  const worth = (x: Parts): number => x.damage + (role === 'Main DPS' ? 0.3 : 2) * x.help
  return results.reduce((a, b) => (worth(b) > worth(a) ? b : a))
}

/** The name of an attack without its stage. */
const baseOf = (name: string): string =>
  name.replace(/ (?:Stage|Charged|Lv\.) ?.*$/, '').replace(/^(?:Total|Enhanced) /, '')
const USUAL =
  /^(?:Basic Attack|Heavy Attack|Resonance Skill|Resonance Liberation|Skill|Skill Damage|Mid-air Attack|Plunging Attack|Stage.*|Intro Skill)$/

function play(p: Person, skills: Skill[], role: Role, buffs: Buff[]): Parts {
  const mine = buffs.filter(
    (b) => !b.team || /all (?:nearby )?|Resonators in the team/.test(b.about)
  )
  const text = plain(skills.map((s) => s.description.en).join('\n'))
  const moves = movesOf(skills)
  const names = [...new Set(moves.map((m) => baseOf(m.name)))]
  const out = skills.find((s) => s.type === 'Outro Skill')
  const applies = (b: Buff, m: Move): boolean => {
    if (!b.team && b.skill === out?.name) return m.skill === out.name
    const said = names.filter((n) => n.length > 5 && !USUAL.test(n) && b.about.includes(n))
    if (said.length > 0) return said.includes(baseOf(m.name))
    if (b.stat === 'times' || /\b(?:this|the|next|current) (?:skill|attack)/i.test(b.about)) {
      const here = names.filter(
        (n) => b.section.includes(n) || (b.section && n.includes(b.section))
      )
      return b.skill === m.skill && (here.length === 0 || here.includes(baseOf(m.name)))
    }
    const kind =
      /(Basic Attack|Heavy Attack|Resonance Skill|Resonance Liberation|Echo Skill) DMG/.exec(
        b.about
      )
    return !kind || b.team || m.damageType === kind[1]
  }
  const sum = (k: Stat, m: Move): number =>
    mine
      .filter((b) => b.stat === k && b.percent && applies(b, m))
      .reduce((x, b) => x + b.amount * (STATUS.test(b.about) ? 0.3 : 1), 0)
  const flat = Math.max(0, ...mine.filter((b) => !b.percent).map((b) => b.amount))
  const power = (m: Move): number => {
    const more = Math.min(1.2, sum('atk', m))
    const stat =
      m.scaling === 'HP'
        ? p.base.hp * 2.6 + 2280
        : m.scaling === 'DEF'
          ? p.base.def * 2.6
          : (p.base.atk + 500) * (1.9 + more) + 350 + flat
    const rate = Math.min(1, 0.7 + sum('critRate', m))
    return (
      stat *
      (1 + rate * (1.6 + sum('critDmg', m))) *
      (1.9 + Math.min(2, sum('dmg', m))) *
      (1 + Math.min(2, sum('amp', m))) *
      (1 + Math.min(2, sum('times', m))) *
      (1 + Math.min(0.5, sum('def', m)) / 2) *
      (1 + sum('res', m))
    )
  }

  let total = 0
  const add = (m: Move, times: number): void => {
    total += (m.percent / 100) * times * power(m)
  }
  const extra = /\b[Pp]er\b|Increase|Additional/
  const again = /Coordinated|Continuous|per tick|Marcato|Inklit|Tonic|Remnant|\(per/i
  const stage = /Stage|Basic Attack|Heavy Attack|Mid-air|Hecate|\d$/
  const slots: Move[] = []
  const intros = moves.filter((m) => m.kind === 'Intro Skill')
  for (const m of moves) {
    if (/Dodge/.test(m.name) || m.kind === 'Intro Skill') continue
    if (again.test(m.name)) add(m, 10)
    else if (/Response|Tune/.test(m.name) || m.kind === 'Tune Break') add(m, 0.4)
    else if (extra.test(m.name)) {
      const of = /[Pp]er (?:Stack of )?(.+?)(?: DMG)?$/.exec(m.name)?.[1] ?? ''
      if (/1,?000 Max HP/.test(of)) add(m, (p.base.hp * 2.6 + 2280) / 1000)
      else {
        const at = text.indexOf(of.replace(/s$/, ''))
        const most = Number(
          (at >= 0 &&
            of &&
            new RegExp(`up to (\\d+)[^.\\n]{0,30}${of}|${of}[^.\\n]{0,80}up to (\\d+)`)
              .exec(text)
              ?.slice(1)
              .find(Boolean)) ||
            3
        )
        add(m, Math.min(60, most) * 0.8)
      }
    } else if (m.kind === 'Resonance Liberation' && !stage.test(m.name)) add(m, 1)
    else slots.push(m)
  }
  const best = intros.reduce<Move | undefined>(
    (a, b) => (!a || b.percent > a.percent ? b : a),
    undefined
  )
  if (best) add(best, 1)
  const strike = /DMG (?:equal to|of) ([\d.%*+]+) of/.exec(plain(out?.description.en ?? ''))?.[1]
  if (strike && best)
    add(
      {
        ...best,
        name: 'Outro',
        skill: out!.name,
        damageType: '',
        scaling: 'ATK',
        percent: sumOf(strike).percent
      },
      1
    )

  // the best attacks there is time for; none can be done over and over
  let left = FIELD[role]
  const needs = (m: Move): number => 0.45 + m.percent / 550
  const rate = (m: Move): number => (m.percent * power(m)) / needs(m)
  for (const m of [...slots].sort((a, b) => rate(b) - rate(a))) {
    if (left <= 0) break
    const most =
      m.cooldown >= 12 || (m.percent > 450 && m.kind === 'Forte Circuit')
        ? 1
        : role === 'Main DPS'
          ? 2
          : 1
    const times = Math.min(most, left / needs(m))
    left -= times * needs(m)
    add(m, times)
  }

  const heal = skills
    .flatMap((s) =>
      s.attributes
        .filter((a) => /Heal|HP recovery/i.test(a.name))
        .map((a) => {
          const v = sumOf(a.values[TOP] ?? a.values.at(-1) ?? '')
          const by = s.hits.find((h) => h.kind === 'Heal')?.scaling ?? 'ATK'
          const stat =
            by === 'HP'
              ? p.base.hp * 2.2 + 2280
              : by === 'DEF'
                ? p.base.def * 2.2
                : p.base.atk * 2.6 + 900
          return v.flat + (v.percent / 100) * stat
        })
    )
    .reduce((x, h) => x + h, 0)
  return { damage: Math.log(total), help: helpOf(buffs), heal: Math.log(1 + heal / 2000) }
}

const WEIGHTS: Record<Role, Record<keyof Parts, number>> = {
  'Main DPS': { damage: 0.9, help: 0.1, heal: 0 },
  'Sub-DPS': { damage: 0.45, help: 0.55, heal: 0 },
  Support: { damage: 0.1, help: 0.7, heal: 0.2 }
}

/** The people, the marks of the game for each, and then the texts in the order of the people. */
export function rankWw([people, marks, ...texts]: string[]): Scored[] {
  const tags = new Map(
    (JSON.parse(marks) as { Id: number; Tag: number[] }[]).map((r) => [r.Id, r.Tag])
  )
  const all = (JSON.parse(people) as Person[]).map((p, i) => {
    const role = roleOf(tags.get(p.id) ?? [])
    const { skills } = JSON.parse(texts[i]) as { skills: Skill[] }
    return { p, role, parts: turn(p, skills, role) }
  })
  const keys = ['damage', 'help', 'heal'] as const
  return all.map(({ p, role, parts }): Scored => {
    const same = all.filter((x) => x.role === role)
    const score = keys.reduce((total, k) => {
      const list = same.map((x) => x.parts[k])
      const mean = list.reduce((a, b) => a + b, 0) / list.length
      const wide = Math.sqrt(list.reduce((a, b) => a + (b - mean) ** 2, 0) / list.length) || 1
      return total + (WEIGHTS[role][k] * (parts[k] - mean)) / wide
    }, 0)
    return { id: p.slug, name: p.name, mode: role, score }
  })
}
export const wwTexts = (people: string, base: string): string[] =>
  (JSON.parse(people) as Person[]).map((p) => `${base}${p.slug}.json`)
