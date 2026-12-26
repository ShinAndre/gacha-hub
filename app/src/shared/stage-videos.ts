import type { Stage, StageGroup, StageIndex } from './guides'

/** Video guides of well known players, found by the codes of the stages in their titles. */

/** In the order they are offered. */
export const AUTHORS = ['KyoStinV', 'Eckogen'] as const
export type Author = (typeof AUTHORS)[number]

/** Id on YouTube, place of the author in AUTHORS, title. */
export type ListedVideo = [id: string, author: number, title: string]

export interface StageVideo {
  id: string
  by: Author
  /** the kind of squad it shows */
  label: string
  /** it shows other stages too: where this one starts is written under the video */
  several: boolean
}

/** "OF-EX-5" and "OF-EX5", "VEC-01" and "VEC-1" are the same stage. */
export const keyOf = (code: string): string =>
  code
    .toUpperCase()
    .replace(/([A-Z])-(?=\d)/g, '$1')
    .replace(/(^|\D)0+(?=\d)/g, '$1')

const NUMBERED = String.raw`(?:[A-Z]{1,4}(?:-[A-Z]{1,3})*-?)?\d{1,2}-\d{1,2}|[A-Z]{1,4}(?:-[A-Z]{1,3})*-?\d{1,2}`
const PART = new RegExp(
  String.raw`(?<![\w#])(?:((?:${NUMBERED})(?:-[A-D](?!\w))?)|([A-Z]{2,4}-[A-D])|(\d{1,2}))(?![\d%])(?! ?(?:stars?|\*|★|points))`,
  'gi'
)
const RANGE = /^\s*(?:to|~|–)\s*$/i
const LIST = /^\s*(?:&|,|\+|and)\s*$/i
const MOST = 30

/** Keys of the stages a title names: "AD-EX-1 to 8", "H16-1 + H16-2", "BD-S-1 & 2". */
export function keysIn(title: string, isKnown: (key: string) => boolean): string[] {
  const keys = new Set<string>()
  let last: { before: string; n: number } | null = null
  let end = 0
  for (const m of title.matchAll(PART)) {
    const between = title.slice(end, m.index)
    end = m.index + m[0].length
    if (m[2]) {
      const [before, letter] = [m[2].slice(0, -1).toUpperCase(), m[2].slice(-1).toUpperCase()]
      const n = letter.charCodeAt(0)
      const from: number = last?.before === before && RANGE.test(between) ? last.n : n
      for (let i = from; i <= n; i++) keys.add(before + String.fromCharCode(i))
      last = { before, n }
      continue
    }
    // the parts of one stage: "SN-S-1-A"
    const part = m[1] && /-[A-D]$/i.test(m[1])
    if (part) {
      keys.add(keyOf(m[1]))
      last = null
      continue
    }
    const code = m[1] ? /^(.*?)(\d+)$/.exec(keyOf(m[1])) : null
    if (!code && !(last && (RANGE.test(between) || LIST.test(between)))) continue
    const n = Number(code ? code[2] : m[3])
    let before: string = code ? code[1] : (last?.before ?? '')
    // "VEC-01 to VEC-12 + SP1 to SP6"
    const family: string = /^[A-Z]+(?=-|$)/.exec(last?.before ?? '')?.[0] ?? ''
    if (code && !isKnown(before + n) && isKnown(`${family}-${before}${n}`))
      before = `${family}-${before}`
    const from: number =
      last?.before === before && RANGE.test(between) && n - last.n < MOST ? last.n : n
    for (let i = from; i <= n; i++) keys.add(before + i)
    last = { before, n }
  }
  return [...keys].filter(isKnown)
}

const plain = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\d#]+/gu, ' ')
    .trim()
const seasonOf = (text: string): string | undefined => /#(\d+)/.exec(text)?.[1]

/** "All HS-EX Stages", without saying how many. */
const EVERY = /\ball ([a-z]{2,4}(?:-[a-z]{1,3})?) stages\b/gi
const CHAPTER = /\ball chapter (\d+) stages\b/i

/** Stages by what a title may call them. */
export function stagesByName(index: StageIndex): {
  find: (title: string) => Stage[]
} {
  const byKey = new Map<string, { stage: Stage; group: StageGroup }[]>()
  // events that come back under the same name are counted from the first; the newest is at the top of the index
  const seasons = new Map<string, string>()
  for (const { id, name } of index.groups) {
    const same = index.groups.filter((g) => g.name === name && g.kind === 'event')
    const written = seasonOf(name)
    if (written) seasons.set(id, written)
    else if (same.length > 1)
      seasons.set(id, String(same.length - same.findIndex((g) => g.id === id)))
  }
  const operations: { name: string; stage: Stage }[] = []
  for (const group of index.groups)
    for (const stage of group.stages) {
      if (group.kind === 'annihilation') {
        operations.push({ name: ` ${plain(stage.name)} `, stage })
        continue
      }
      const key = keyOf(stage.code)
      byKey.set(key, [...(byKey.get(key) ?? []), { stage, group }])
    }
  const find = (title: string): Stage[] => {
    const words = ` ${plain(title)} `
    const chapter = CHAPTER.exec(title)?.[1]
    const keys = new Set(keysIn(title, (k) => byKey.has(k)))
    if (chapter) for (const key of byKey.keys()) if (key.startsWith(`${chapter}-`)) keys.add(key)
    if (keys.size === 0)
      for (const [, before] of title.matchAll(EVERY))
        for (const key of byKey.keys())
          if (key.replace(/\d+$/, '') === before.toUpperCase()) keys.add(key)
    const named = [...keys].flatMap((key) => {
      const all = byKey.get(key) ?? []
      if (new Set(all.map((s) => s.group.id)).size < 2) return all
      // several events use this code: the title must say which one it is
      const season = seasonOf(title)
      if (season) return all.filter(({ group }) => seasons.get(group.id) === season)
      const written = all.filter(
        ({ group }) => !seasons.has(group.id) && words.includes(` ${plain(group.name)} `)
      )
      // the name of one may be the beginning of the name of another
      const longest = Math.max(...written.map(({ group }) => group.name.length))
      return written.filter(({ group }) => group.name.length === longest)
    })
    return [
      ...named.map((n) => n.stage),
      ...operations.filter((o) => words.includes(o.name)).map((o) => o.stage)
    ]
  }
  return { find }
}

const has = {
  challenge: /challenge mode|normal\s*\/\s*challenge|\bCM\b/i,
  alsoNormal: /\+\s*(?:challenge|CM\b)|normal\s*\/\s*challenge/i,
  adverse: /\badverse\b/i,
  alsoStandard: /[+&]\s*adverse|standard\s*\/\s*adverse/i,
  farm: /trust farm|max efficiency/i
}

/** The words for the squad, the first that fits. */
const SQUADS: [RegExp, string][] = [
  [/trust farm/i, 'Trust farm'],
  [/premium afk/i, 'AFK, premium operators'],
  [/semi[- ]?afk/i, 'Nearly AFK'],
  [/afk/i, 'AFK, easy'],
  [/low[- ](?:lvl-)?rarity|low stars|low (?:&|and) easy/i, 'Low rarity'],
  [/low[- ]end/i, 'Low end squad'],
  [/high end/i, 'High end squad'],
  [/easy/i, 'Easy']
]

export function labelOf(title: string): string {
  const squad = SQUADS.find(([words]) => words.test(title))?.[1] ?? 'Guide'
  const notes = [
    has.challenge.test(title) &&
      (has.alsoNormal.test(title) ? 'also Challenge Mode' : 'Challenge Mode'),
    has.adverse.test(title) && (has.alsoStandard.test(title) ? 'also Adverse' : 'Adverse')
  ]
  return [squad, ...notes.filter(Boolean)].join(', ')
}

/** Lower comes first. */
function rank(title: string, stage: Stage): number {
  const other =
    stage.mode === 'Adverse'
      ? !has.adverse.test(title)
      : has.adverse.test(title) && !has.alsoStandard.test(title)
  const onlyChallenge = has.challenge.test(title) && !has.alsoNormal.test(title)
  return (has.farm.test(title) ? 4 : 0) + (other ? 2 : 0) + (onlyChallenge ? 1 : 0)
}

const SHOWN = 10

/** The guides for a stage: by author, the ones for the plain stage first. */
export function videosFor(stage: Stage, index: StageIndex, list: ListedVideo[]): StageVideo[] {
  const { find } = stagesByName(index)
  const fit = list.flatMap(([id, author, title]) => {
    const stages = find(title)
    return AUTHORS[author] && stages.some((s) => s.id === stage.id)
      ? [{ id, author, title, several: new Set(stages.map((s) => s.code + s.name)).size > 1 }]
      : []
  })
  const seen = new Map<string, number>()
  return fit
    .map((v) => ({ ...v, rank: rank(v.title, stage) }))
    .sort((a, b) => a.author - b.author || a.rank - b.rank)
    .slice(0, SHOWN)
    .map(({ id, author, title, several }) => {
      const label = labelOf(title)
      const same = `${author} ${label}`
      const n = (seen.get(same) ?? 0) + 1
      seen.set(same, n)
      return { id, by: AUTHORS[author], label: n > 1 ? `${label} (${n})` : label, several }
    })
}

/** A line under a video: where a stage starts. */
export interface Mark {
  at: number
  title: string
}

export function marksIn(description: string): Mark[] {
  return description.split('\n').flatMap((line) => {
    const m = /^\s*(?:(\d+):)?(\d{1,2}):(\d\d)\s+(\S.*)$/.exec(line)
    return m
      ? [{ at: Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]), title: m[4].trim() }]
      : []
  })
}

/** Second where the stage starts; null when it is not written. */
export function startOf(stage: Stage, marks: Mark[]): number | null {
  const key = keyOf(stage.code)
  const own = marks.filter((m) => keysIn(m.title, (k) => k === key).length > 0)
  const wanted = own.filter((m) => has.adverse.test(m.title) === (stage.mode === 'Adverse'))
  return (wanted[0] ?? own[0])?.at ?? null
}
