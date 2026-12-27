import type { BenchBonus, BenchHit, BenchKind, BenchStat, BenchText } from '../../../shared/bench'
import type { Gift, Said } from './said'

/** A text of the game and the numbers of its marks (`#1[i]%`), one list for each level. */
export interface GameText {
  desc: string
  params: number[][]
}

/** A number of the text: a mark whose value changes with the level, or written as it is. */
const PCT = '(?:«\\d+»%|\\d+(?:\\.\\d+)?%)'
const NUM = '(?:«\\d+»|\\d+(?:\\.\\d+)?)'
const PCTS = `${PCT}(?:/${PCT})*`

const marks = (desc: string): string =>
  desc
    .replace(/#(\d+)\[[^\]]*\]/g, '«$1»')
    .replace(/\bDr\. /g, 'Dr ')
    .replace(/Deals («\d+»% of [^.]*?ATK) as (\w+) DMG to/g, 'Deals $2 DMG equal to $1 to')
    .replace(/\s+/g, ' ')
    // one thing, not several clauses
    .replace(
      /(Basic ATK|Skill|Ultimate|Follow-Up ATK), (?=(?:and |or )?(?:Basic ATK|Skill|Ultimate|Follow-Up ATK))/g,
      '$1 & '
    )

/** Values by level; shares are kept as in the files, fractions. */
function valuesOf(token: string, params: number[][]): number[] {
  const mark = /«(\d+)»/.exec(token)
  if (!mark) return [Number.parseFloat(token) / (token.endsWith('%') ? 100 : 1)]
  return params.map((p) => p[Number(mark[1]) - 1] ?? 0)
}
const isShare = (token: string): boolean => token.endsWith('%')

/** The text as the game shows it: the numbers that change with the level are apart. */
export function textOf(text: string, params: number[][]): BenchText {
  const numbers: string[][] = params.map(() => [])
  const out = text.replace(/ & /g, ', ').replace(/«(\d+)»(%?)/g, (_, i: string, pct: string) => {
    const said = params.map((p) => {
      const v = p[Number(i) - 1] ?? 0
      return `${Number((pct ? v * 100 : v).toFixed(2))}${pct}`
    })
    if (said.every((x) => x === said[0])) return said[0] ?? '0'
    said.forEach((x, level) => numbers[level].push(x))
    return `{${numbers[0].length - 1}}`
  })
  return { text: out, ...(numbers[0]?.length && { numbers }) }
}

const sentences = (desc: string): string[] =>
  marks(desc)
    .split(/(?<=[.;]["”]?)\s+(?=["“A-Z«])/)
    .map((s) => s.trim())
    .filter(Boolean)

const OWNER_STAT = /\b(ATK|DEF|Max HP)\b/
const NOT_DAMAGE = /absorb|offset|block|can take|Super Break|Elation DMG|True DMG|original DMG/

function target(after: string): BenchHit['to'] {
  if (/evenly|distributed|split/.test(after)) return 'split'
  if (/random/.test(after)) return 'random'
  if (/all (?:other|the other)|other enem/.test(after)) return 'others'
  if (/all enem/.test(after)) return 'all'
  if (/adjacent/.test(after)) return 'near'
  return 'one'
}

/** Every "DMG equal to" of a skill, with whom it hits and how many times. */
export function hitsOf({ desc, params }: GameText): BenchHit[] {
  const out: BenchHit[] = []
  let carried: { times: number[] } | null = null
  for (const s of sentences(desc)) {
    const found = [
      ...s.matchAll(
        new RegExp(
          `(Additional |Break )?(DMG|DoT)((?: \\w+){0,8}?)(?: by an amount)?,? (?:is )?equal to (?:a total of |a max of )?(?:(${PCTS})|\\((${NUM}) × (?:Break Effect|Elation) \\+ (${PCT})\\))((?: and ${PCT})?) of `,
          'g'
        )
      )
    ]
    const count = new RegExp(
      `(?:[Dd]eals?|dealing|for|[Ll]aunch(?:es)?|additionally deal) (?:an? )?(?:DMG )?(?:for )?(${NUM})[ -]?(?:additional |extra )?(?:instances?|instance\\(s\\)|times?|time\\(s\\)|extra time\\(s\\)|extra times|hits?)`
    ).exec(s)
    found.forEach((m, i) => {
      const end = found[i + 1]?.index ?? s.length
      const rest = s.slice(m.index + m[0].length, end)
      const before = s.slice(i ? found[i - 1].index + found[i - 1][0].length : 0, m.index)
      if (NOT_DAMAGE.test(before.slice(-60)) || /absorb|Shield/.test(before.slice(-40))) return
      const breaks = /^[^,.]*?Break DMG/.test(rest)
      const stat = OWNER_STAT.exec(rest)
      if (!breaks && !stat) return
      const after = m[3] + ' ' + rest.slice(breaks ? 0 : stat!.index)
      const own = after.split(
        / and (?=(?:additionally|then|at the|gains?|deals?|inflicts?|restores?|consumes|obtains|recovers|increases|enhances|launches|removes|provides|delays|clears|\w+ (?:Additional )?DMG|\w+ $))|, (?=and|with an?|which has|as well)/
      )[0]
      // of somebody else, or of the enemy
      if (/^(?:the Bondmate's|that ally's|their (?:Max HP|ATK))/.test(rest)) return
      const said = `${m[3]} ${own}`
      const to =
        !/enem|target/.test(said) && /(?:on|deals) all enemies/.test(before)
          ? 'all'
          : !/enem|target/.test(said) && /adjacent targets take/.test(before)
            ? 'near'
            : /each enemy/.test(said)
              ? 'all'
              : target(said)
      const each = /each|instance being/.test(before)
      let times: number[] | undefined
      if (each && count && count.index < m.index) times = valuesOf(count[1], params)
      else if (each && carried) times = carried.times
      const dot =
        m[2] === 'DoT' ||
        /at the (?:beginning|start) of (?:each|the)[^.]*turn|While Frozen/.test(s) ||
        undefined
      const kind = breaks ? 'break' : m[1] === 'Additional ' ? 'extra' : dot ? 'dot' : undefined
      const base: Omit<BenchHit, 'values' | 'to'> = {
        of: breaks ? 'break' : stat![1] === 'ATK' ? 'atk' : stat![1] === 'DEF' ? 'def' : 'hp',
        ...(times && times.some((t) => t !== 1) && { times }),
        ...(kind && { kind }),
        ...(m[5] && {
          [/× Elation/.test(m[0]) ? 'perElation' : 'perBreak']: valuesOf(m[5], params)
        }),
        ...(/Garmentmaker's|Evey's|Mem's|Demiurge's|Songbirds/.test(rest.slice(0, 40)) && {
          memo: true as const
        })
      }
      const values = valuesOf((m[4] ?? m[6]).split('/').pop()!, params)
      out.push({ ...base, values, to })
      // "one enemy and enemies adjacent to it": the same on both
      if (
        to === 'near' &&
        /(?:one|single|this) [^,.]*? and (?:their |its |any |the )?(?:adjacent|enemies adjacent)/.test(
          own
        )
      )
        out.push({ ...base, values, to: 'one' })
      const second = m[7] || new RegExp(`(?:ATK|Max HP) and ${PCT} of `).exec(rest)?.[0]
      const more = second && new RegExp(PCT).exec(second)
      if (more) out.push({ ...base, values: valuesOf(more[0], params), to })
      const plusDef = new RegExp(`plus (${PCT}) of [^.]*?DEF`).exec(rest)
      if (plusDef) out.push({ ...base, of: 'def', values: valuesOf(plusDef[1], params), to })
    })
    // 40% Fire Elation DMG: of nobody's stat
    const joys = [...s.matchAll(new RegExp(`(${PCT}) (?:\\w+ )?Elation DMG`, 'g'))]
    joys.forEach((m, i) => {
      const before = s.slice(0, m.index)
      if (/increas\w*[^,]*$|by $/.test(before)) return
      const after = s.slice(m.index + m[0].length, joys[i + 1]?.index ?? s.length)
      const own = new RegExp(`(${NUM}) (?:additional |extra )?instances?(?:\\(s\\))? of $`).exec(
        before
      )
      const each = /each|instance being/i.test(before)
      const n = own
        ? valuesOf(own[1], params)
        : each && count && count.index < m.index
          ? valuesOf(count[1], params)
          : each
            ? carried?.times
            : undefined
      out.push({
        values: valuesOf(m[1], params),
        of: 'elation',
        kind: 'elation',
        to: target(after),
        ...(n && n.some((t) => t !== 1) && { times: n })
      })
    })
    const last = found.at(-1)
    carried =
      count && (!last || count.index > last.index) ? { times: valuesOf(count[1], params) } : null
  }
  return out
}

const KIND_WORDS: [RegExp, BenchKind][] = [
  [/Basic ATK/, 'basic'],
  [/\bSkill\b(?! Point)/, 'skill'],
  [/Ultimate/, 'ult'],
  [/Follow-[Uu]p ATK|Counter/, 'follow'],
  [/\bDoT\b/, 'dot'],
  [/Additional DMG/, 'extra'],
  [/Break DMG/, 'break'],
  [/Elation DMG|Elation Skill/, 'elation'],
  [
    /[Mm]emosprite(?:'s)? (?:Skill )?DMG|(?:dealt by|of) (?:the wearer's |their |the |all ally )?memosprite/,
    'memo'
  ]
]

/** Stats a phrase names, the last ones before the number. */
function statsIn(phrase: string): BenchStat[] {
  const out: BenchStat[] = []
  let rest = phrase
  const take = (r: RegExp, stat: BenchStat): void => {
    if (!r.test(rest)) return
    out.push(stat)
    rest = rest.replace(r, ' ')
  }
  take(/RES PEN/, 'pen')
  take(/\bElation\b(?! (?:DMG|Skill|character))/, 'elation')
  take(/CRIT Rate/, 'cr')
  take(/CRIT DMG/, 'cd')
  take(/Break Effect/, 'be')
  take(/Effect Hit Rate/, 'ehr')
  take(/Effect RES/, 'res')
  take(/Energy Regeneration Rate/, 'err')
  take(/Outgoing Healing/, 'heal')
  if (
    out.length === 0 &&
    /received (?:[\w-]+ ){0,3}(?:DMG|DoT)|DMG (?:\w+ ){0,3}?(?:taken|received|takes?|receives?)|(?:DoT) taken/.test(
      rest
    )
  )
    return ['vuln']
  take(/Max HP/, 'hpP')
  take(/\bSPD\b/, 'spdP')
  rest = rest.replace(/Basic ATK|Follow-[Uu]p ATK|Joint ATK/g, ' ')
  take(/\bATK\b/, 'atkP')
  take(/\bDEF\b/, 'defP')
  if (out.length === 0) take(/\bDMG\b|\bDoT\b/, 'dmg')
  return out
}

/** Nothing the calculation can use: chances, multipliers, healing, what is measured on something else. */
const NOT_BONUS =
  /multiplier|chance|Toughness|Weakness Break Efficiency|healing|Heal|Shield|Elation (?:Skill|character)|Punchline|max(?:imum)? number|probability|original|Energy(?! Regen)|current HP|action|Aggro|taunt|absor|Banger|[Mm]errymake|Reduction|\bcap\b|limit|Super Break|offset/

/** It goes to somebody else than who is tested. */
const OTHERS =
  /except the wearer|excluding this unit|teammates have|(?:single|one) (?:target |designated |other )*ally|target ally|all other allies|other teammate|ability target's|dealt by the target\b|target character|the first character|character with ["“]|Bondmate|Beatified|["“]Shifu["”]?'s|Shifu's|Foxian Prayer|Aha's SPD|[Uu]sed on (?!an? )|the next ally/

const NEEDS: [RegExp, NonNullable<BenchBonus['need']>['stat']][] = [
  [/Max Energy/, 'energy'],
  [/\bSPD\b/, 'spd'],
  [/\bElation\b(?! (?:DMG|Skill|character))/, 'elation'],
  [/CRIT Rate/, 'cr'],
  [/CRIT DMG/, 'cd'],
  [/Break Effect/, 'be'],
  [/Effect Hit Rate/, 'ehr'],
  [/Effect RES/, 'res'],
  [/Max HP/, 'hp'],
  [/\bDEF\b/, 'def'],
  [/\bATK\b/, 'atk']
]
/** For every 10 SPD that exceeds 100. */
const PER = new RegExp(
  `for every (${PCT}|${NUM})(?: points?)?(?: of)? (SPD|CRIT DMG|Effect Hit Rate|Break Effect|DEF|ATK|Max HP|excess point)(?:[^,.]*?(?:exceed\\w*|above|over|greater than) (${PCT}|${NUM}))?`,
  'i'
)
const CAP = new RegExp(`up to (?:a |an )?max(?:imum)?(?: DMG)? increase of (${PCT})`)
const NEED = new RegExp(
  `(?:When|when|If|if|While|while)[^,.]*?(Max Energy|Elation(?! (?:DMG|Skill|character))|SPD|CRIT Rate|CRIT DMG|Break Effect|Effect Hit Rate|Effect RES|Max HP|DEF|ATK)[^,.]{0,45}?(?:is|reaches|exceeds|at|than|to|or)? ?((?:${PCT}|${NUM})(?:/(?:${PCT}|${NUM}))*)( or (?:higher|more|above|greater))?`
)

const SCALED = new RegExp(
  `[Ii]ncreas\\w* ([^.;]*?)(?:,? by an amount (?:that is )?equal to|,? equal to|,? by) (${PCTS}) of ([^.;,%]*?)(SPD|CRIT DMG|Break Effect|Effect Hit Rate|Max HP|DEF|ATK|Elation)(?: plus (${PCT}|${NUM}))?`,
  'g'
)
const WHOLE = new RegExp(
  `(?:increases? to|DMG [^,.]*?is|becomes?) ((?:${PCT}(?:/| or ))*${PCT}) of (?:the|their) original DMG`
)

/** What was read by hand, by level, as bonuses. */
export const given = (levels: Gift[][], text: BenchText, id: string, from = 0): BenchBonus[] =>
  levels[0].map((gift, i) => {
    const { value, most = 1, start = most, ...rest } = gift
    return {
      ...rest,
      ...text,
      id: `${id}.${from + i}`,
      values: levels.map((l) => l[i]?.value ?? value),
      most,
      start
    }
  })

/** Bonuses a text gives, one for each sentence and stat, and the sentences left out. */
export function bonusesOf(
  { desc, params }: GameText,
  id: string,
  said: Said[] = []
): { bonuses: BenchBonus[]; left: BenchText[] } {
  const bonuses: BenchBonus[] = []
  const left: BenchText[] = []
  const all = sentences(desc)
  all.forEach((s, at) => {
    const byHand = said.find((x) => x.says.test(s))
    if (byHand) {
      const levels = (params.length ? params : [[]]).map(byHand.gives)
      bonuses.push(...given(levels, textOf(s, params), id, bonuses.length))
      return
    }
    const before = bonuses.length
    const found = [
      // increases its ATK by 10%
      ...s.matchAll(
        new RegExp(
          `([Ii]ncreas|[Gg]ain|[Rr]ais|[Bb]oost|[Rr]educ|[Dd]ecreas|lower(?=s|ed|ing))\\w*,? ([^.;]*?)(?:,? equal to|,? by(?: an amount equal to)?(?: an extra| an additional| a further)?| of) (${PCTS}|${NUM}(?:/${NUM})*)`,
          'g'
        )
      ),
      // its ATK increases by 10%
      ...s.matchAll(
        new RegExp(
          `(?:^|[,;]["”]? |and |then |, |the |their |its |her |his |wearer's )([^,.;]*?) (?:is |are |will |has their |additionally |further |also |has )*(increas|reduc|decreas|lower(?=s|ed|ing))\\w*(?: by)?(?: an extra| an additional| a further)? (${PCTS}|${NUM}(?:/${NUM})*)`,
          'g'
        )
      ),
      // ignores 10% of the DEF, deals 12% more DMG, 28% increased CRIT DMG
      ...s.matchAll(
        new RegExp(`(ignor)\\w* (?:an additional |an extra )?(${PCTS})( of [^.;]*?DEF| DEF)`, 'g')
      ),
      ...s.matchAll(
        new RegExp(`(${PCTS}) (more|increased|extra) ([^.;,%]*?(?:DMG|RES PEN|DEF))`, 'g')
      ),
      // gains an extra 15% DEF
      ...s.matchAll(
        new RegExp(
          `(?<=gains? (?:an extra |an additional )?)(${PCT})( )(ATK|DEF|SPD|Max HP|CRIT Rate|CRIT DMG)\\b`,
          'g'
        )
      ),
      // ... by 8% and DMG by 12%
      ...s.matchAll(new RegExp(`(?<=${PCT})()( and| and their|,) ([^,.;]{2,40}?) by (${PCT})`, 'g'))
    ]
    const seen = new Set<string>()
    for (const m of found) {
      let verb: string
      let phrase: string
      let token: string
      let ignores = false
      if (m[1] === '') {
        if (!/[Ii]ncreas/.test(s.slice(0, m.index)) || /increas|reduc|decreas/.test(m[3])) continue
        verb = 'increas'
        phrase = m[3]
        token = m[4]
      } else if (/^ignor/.test(m[0])) {
        ignores = true
        verb = 'ignor'
        token = m[2]
        phrase = m[3]
      } else if (/^(?:increas|gain|rais|boost|reduc|decreas|lower)/i.test(m[1])) {
        verb = m[1]
        phrase = m[2]
        token = m[3]
      } else if (/^(?:more|increased|extra| )$/.test(m[2])) {
        verb = 'increas'
        phrase = /(?:receives?|takes?|suffers?) (?:an? )?$/.test(s.slice(0, m.index))
          ? `received ${m[3]}`
          : m[3]
        token = m[1]
      } else {
        verb = m[2]
        phrase = m[1]
        token = m[3]
      }
      const end = m.index! + m[0].length
      const after = s.slice(end)
      // the last thing named before the number is what changes
      const near =
        phrase
          .split(/,|\bwhen\b|\bafter\b|\bincreases?\b|\breduces?\b/)
          .filter((part) => statsIn(part).length > 0 || /\bRES\b/.test(part))
          .pop() ?? phrase
      if (NOT_BONUS.test(near) || /^ of/.test(after)) continue
      if (!ignores && /reduc|lower|decreas/.test(near)) continue
      const down = /reduc|decreas|lower/i.test(verb)
      let stats: BenchStat[] = ignores ? ['shred'] : statsIn(near)
      const enemy = /enem|target's|targets'|their|attacked|its/.test(s.slice(0, end))
      if (down) {
        if (stats.includes('defP') && enemy) stats = ['shred']
        else if (/\bRES\b/.test(near) && !/Effect RES/.test(near)) stats = ['pen']
        else continue
      } else if (/\bRES\b/.test(near) && !/RES PEN|Effect RES/.test(near)) continue
      const share = isShare(token.split('/')[0])
      if (!share) {
        // points of speed are the only plain number that matters
        if (!(stats.length === 1 && stats[0] === 'spdP')) continue
        stats = ['spd']
      }
      if (stats.length === 0) continue
      const tail = after.split(/[.;]/)[0]
      const scope = `${ignores ? s.slice(0, m.index) + tail : near} ${/^,? (?:dealt|for|of|to|when|caused)[^,]*/.exec(tail)?.[0] ?? ''}`
      // "Basic ATK deals 40% more DMG": the kind is named before
      const dealer =
        m[2] === 'more'
          ? (/(?:^|[,;] |and )([^,;]*?) deals? (?:an )?$/.exec(s.slice(0, m.index))?.[1] ?? '')
          : ''
      const only = ['dmg', 'cd', 'cr', 'shred', 'pen', 'vuln'].includes(stats[0])
        ? KIND_WORDS.filter(([r]) =>
            r.test(
              ignores
                ? (/(?:Basic ATK|Skill|Ultimate|Follow-[Uu]p ATK|DoT|Break DMG|Elation DMG|Elation Skill)[^,]*$/.exec(
                    s.slice(0, m.index)
                  )?.[0] ?? '')
                : `${dealer} ${scope.replace(/after[^,]*/g, '')}`
            )
          ).map(([, k]) => k)
        : []
      if (
        only.length === 0 &&
        ['dmg', 'cd', 'cr', 'shred', 'pen', 'vuln'].includes(stats[0]) &&
        /^During the Ultimate|end of (?:the|the current|her|his|this) Ultimate/.test(s)
      )
        only.push('ult')
      if (only.length === 0 && /^During the use of Elation Skill/.test(s)) only.push('elation')
      // "This effect can stack up to 6 time(s)" comes after, for all that was said
      const next = all[at + 1] ?? ''
      const added = [next, ...(/^At the same time/.test(next) ? [all[at + 2] ?? ''] : [])].filter(
        (n) =>
          /^(?:This|The|These|Up to|Max|Stack|Can)\b[^,]*?(?:stack|up to|max)/.test(n) &&
          !/trigger/.test(n)
      )
      const context = [s, ...added].join(' ')
      const stack = new RegExp(
        // valid for a max of 3 DoTs
        `max of (${NUM}) DoT|` +
          `(?:stack(?:ing|s|able)?|up to|max(?:imum)?(?: of)?)[^.;]{0,30}?(${NUM}) (?:time|stack)|up to (${NUM}) stack|max(?:imum)? of (${NUM}) (?:time|stack)`
      ).exec(context)
      const each = /for (?:every|each)/i.test(s)
      const byStack = /(?:each|every|per) (?:["“][^"”]*["”] )?(?:stack|point)/i.test(s)
      const elsewhere =
        !stack && byStack
          ? new RegExp(
              `(?:up to|max(?:imum)?(?: of)?|stacking|stacks?)[^.;%]{0,40}?(${NUM})(?!%)`
            ).exec(all.join(' '))
          : null
      const counted = stack ?? elsewhere
      const per = PER.exec(s)
      const cap = CAP.exec(s)
      const share1 = valuesOf(token.split('/')[0], params)[0]
      const most = counted
        ? Math.max(1, ...valuesOf(counted.slice(1).find(Boolean)!, params))
        : cap && share1
          ? Math.max(1, Math.round(valuesOf(cap[1], params)[0] / share1))
          : byStack
            ? 10
            : 1
      if (each && !counted && !cap && !byStack) continue
      const tokens = token.split('/')
      const need = NEED.exec(s.slice(0, m.index! + m[0].length))
      const marksOfNeed = need?.[2].split('/') ?? []
      const needs = need && (need[3] || /reach|higher|greater|more|exceed/.test(need[0]))
      const other = OTHERS.test(s) && stats[0] !== 'vuln' && !(down && stats[0] !== 'cr')
      const steps = tokens.length > 1 && needs && marksOfNeed.length === tokens.length
      // of "8%/12% against enemies with 2/3 debuffs" the last, the most it gives
      const values = (steps ? tokens : [tokens.at(-1)!]).map((t) => valuesOf(t, params))
      for (const stat of stats)
        values.forEach((_, i) => {
          const key = `${stat}|${token}|${i}|${only}`
          if (seen.has(key)) return
          seen.add(key)
          bonuses.push({
            id: `${id}.${bonuses.length}`,
            ...textOf(s, params),
            stat,
            // of "12%/18%" the second takes the place of the first
            values: i ? values[i].map((v, l) => v - values[i - 1][l]) : values[i],
            ...(only.length > 0 && { only }),
            most,
            start: other ? 0 : byStack && !counted && !cap ? 3 : most,
            ...(per &&
              per[2] !== 'excess point' && {
                per: {
                  stat: NEEDS.find(([r]) => r.test(per[2]))![1],
                  each: valuesOf(per[1], params)[0],
                  from: per[3] ? valuesOf(per[3], params)[0] : 0
                }
              }),
            ...(/point of Energy/.test(s) && {
              per: { stat: 'energy' as const, each: 1, from: 0 }
            }),
            ...(needs &&
              marksOfNeed[i] && {
                need: {
                  stat: NEEDS.find(([r]) => r.test(need[1]))![1],
                  min: valuesOf(marksOfNeed[i], params)[0]
                }
              })
          })
        })
    }
    // what was said before counts twice
    if (/aforementioned effects increase by 100%/.test(s))
      for (const known of [...bonuses])
        bonuses.push({ ...known, id: `${id}.${bonuses.length}`, ...textOf(s, params) })
    // by 25% of its Break Effect plus 10%
    for (const m of s.matchAll(SCALED)) {
      const to = statsIn(m[1].split(/,|\bincreases?\b/).pop()!)
      const of = NEEDS.find(([r]) => r.test(m[4]))![1]
      const flat = ['hp', 'atk', 'def', 'spd'].includes(of)
      if (NOT_BONUS.test(m[1]) || /\bdeals?(?:ing)?\b/.test(m[1])) continue
      const tokens = m[2].split('/')
      const max = new RegExp(`up to (?:a )?max(?:imum)?[^.;]*?of (${PCTS})`).exec(s)?.[1].split('/')
      const start = OTHERS.test(s) ? 0 : 1
      to.forEach((share, i) => {
        if (flat && !['atkP', 'hpP', 'defP', 'spdP'].includes(share)) return
        const stat = (flat ? share.slice(0, -1) : share) as BenchStat
        // CRIT Rate/CRIT DMG by 10%/50%: one each
        const at = tokens.length === to.length ? i : 0
        const common = { ...textOf(s, params), stat, most: 1, start }
        bonuses.push({
          ...common,
          id: `${id}.${bonuses.length}`,
          values: valuesOf(tokens[at], params),
          of,
          ...(max && { max: valuesOf(max[at] ?? max[0], params)[0] })
        })
        if (m[5] && !/^ of/.test(s.slice(m.index + m[0].length)))
          bonuses.push({
            ...common,
            id: `${id}.${bonuses.length}`,
            values: valuesOf(m[5], params)
          })
      })
    }
    // Elation DMG alone "merrymakes" by 15%
    for (const m of s.matchAll(new RegExp(`merrymakes? [^.%]*?by (${PCT})`, 'gi')))
      bonuses.push({
        id: `${id}.${bonuses.length}`,
        ...textOf(s, params),
        stat: 'merry',
        values: valuesOf(m[1], params),
        most: 1,
        start: 1
      })
    // increases to 115%/160% of the original DMG
    const whole = WHOLE.exec(s)
    if (whole) {
      const only = KIND_WORDS.filter(([r]) => r.test(s.slice(0, whole.index))).map(([, k]) => k)
      bonuses.push({
        id: `${id}.${bonuses.length}`,
        ...textOf(s, params),
        stat: 'final',
        values: valuesOf(whole[1].split(/\/| or /).pop()!, params).map((v) => v - 1),
        ...(only.length > 0 && { only }),
        most: 1,
        start: 1
      })
    }
    if (
      bonuses.length === before &&
      /DMG|ATK|CRIT|DEF|SPD|RES|Max HP|Break Effect/.test(s) &&
      new RegExp(PCT).test(s) &&
      !/(?:DMG|DoT)[^.]*equal to/.test(s)
    )
      left.push(textOf(s, params))
  })
  return { bonuses, left }
}
