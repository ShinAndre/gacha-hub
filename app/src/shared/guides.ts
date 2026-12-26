/** Guides: how to farm, and the stages of Arknights. */

export type GuideTopic = 'premium' | 'resources' | 'routine'

export interface GuideSection {
  title: string
  /** 2 or 3, as on the page */
  level: number
  text?: string
  list?: string[]
  tables?: { head: string[]; rows: string[][] }[]
}

export interface GuidePage {
  title: string
  topic: GuideTopic
  url: string
  /** address of a picture of what the page is about */
  picture?: string
  /** ISO date (UTC) the page says it was last updated */
  sourceUpdated?: string
  /** when the pages of a guide are not all of its `source` */
  source?: string
  /** ISO time it was put together, for one made of many pages that are not asked for every day */
  readAt?: string
  /** none: the page could not be read, only its link is left */
  sections: GuideSection[]
}

export interface FarmingGuide {
  source: string
  pages: GuidePage[]
}

export interface MaterialStage {
  stageId: string
  code: string
  sanity: number
  /** items per run */
  rate: number
  /** runs players have reported */
  runs: number
}

export interface MaterialGuide {
  source: string
  items: { id: string; name: string; tier: number; stages: MaterialStage[] }[]
}

export type StageMode = 'Story' | 'Standard' | 'Adverse'
export type DropKind = 'first' | 'regular' | 'special' | 'extra'

export interface Stage {
  id: string
  code: string
  name: string
  mode?: StageMode
  sanity: number
  /** recommended level, in the words of the game */
  level?: string
  boss?: boolean
  exp: number
  lmd: number
  description: string
  /** the same stage with a condition, and what it is */
  challenge?: string
  /** the hardest version, only in the latest episodes */
  extreme?: string
  /** of the level file, without extension */
  path: string
  /** `rate`: how often, in the words of the game */
  drops: { id: string; kind: DropKind; rate?: string }[]
}

export interface StageGroup {
  id: string
  name: string
  /** "Episode 5", "Side Story"... */
  label: string
  kind: 'campaign' | 'event' | 'annihilation' | 'supplies'
  /** ISO times an event ran, or will run, the first one first */
  runs?: { start: string; end: string }[]
  /** ISO time since when an event is always open */
  permanentFrom?: string
  /** 1 (Monday) to 7, when it is not open every day */
  days?: number[]
  stages: Stage[]
}

export interface EnemyStats {
  hp: number
  atk: number
  def: number
  res: number
}

export interface Enemy {
  name: string
  kind: 'normal' | 'elite' | 'boss'
  flying?: boolean
  /** deals Arts damage */
  arts?: boolean
  notes: string[]
  /** by level, as the stages count them */
  levels: EnemyStats[]
}

export interface StageIndex {
  groups: StageGroup[]
  items: Record<string, { name: string; icon: string }>
  enemies: Record<string, Enemy>
  /** operators and summoned units by their Chinese name */
  units: Record<string, { id: string; name: string }>
}

/** A way enemies take over the map. */
export interface StageRoute {
  /** corners as [column, row] from the top left; a new part begins where the enemies disappear and come back */
  parts: [number, number][][]
  flying?: boolean
  /** ids of the enemies that take it */
  enemies: string[]
}

export interface StageDetail {
  /** `count` 0: it only appears under some conditions; `stats`: where this stage changes them */
  enemies: { id: string; level: number; count: number; stats?: Partial<EnemyStats> }[]
  /** operators on the field at once */
  limit: number
  life: number
  dp: number
  /**
   * rows from the top, a character per tile: `S` entrance, `F` entrance of flying units, `E` objective, `h`/`l` high and low
   * ground for operators, `H`/`L` the same without operators, `X` closed, `O` hole
   */
  map: string[]
  routes: StageRoute[]
  /** when each kind of enemy first comes: how many others came before it */
  arrivals?: { id: string; after: number }[]
  /** the Story version is not published: these are the data of the Standard one, which is harder */
  standard?: boolean
}

export interface Squad {
  id: number
  author: string
  likes: number
  dislikes: number
  /** ISO time */
  uploaded: string
  /** also, or only, for the version with the condition */
  challenge: 'no' | 'also' | 'only'
  operators: SquadUnit[]
  /** one operator of each group */
  choices: SquadUnit[][]
  /** what the steps call each of them, in Chinese */
  groupNames?: string[]
}

export interface SquadUnit {
  /** Chinese name, as the source writes it */
  name: string
  skill?: number
  elite?: number
  level?: number
}

export interface SquadStep {
  do: 'deploy' | 'skill' | 'retreat'
  name: string
  /** column and row, from 0 at the top left */
  at?: [number, number]
  facing?: string
  /** enemies defeated before it */
  kills?: number
  /** deployment points needed before it */
  dp?: number
}

export type EventStatus = 'running' | 'upcoming' | 'permanent' | 'closed'

export function eventStatus(g: StageGroup, now: string): EventStatus {
  const runs = g.runs ?? []
  if (runs.some((r) => r.start <= now && now < r.end)) return 'running'
  if (g.permanentFrom && g.permanentFrom <= now) return 'permanent'
  return runs.some((r) => now < r.start) ? 'upcoming' : 'closed'
}

/** The run that is on now, or the next one, or the last one. */
export function shownRun(g: StageGroup, now: string): { start: string; end: string } | undefined {
  return g.runs?.find((r) => now < r.end) ?? g.runs?.at(-1)
}

export const statsOf = (
  enemy: Enemy | undefined,
  level: number,
  changed: Partial<EnemyStats> = {}
): EnemyStats | null => {
  const base = enemy?.levels[level] ?? enemy?.levels.at(-1)
  return base ? { ...base, ...changed } : null
}

/** The most ways a map can show and still be read. */
export const MOST_ROUTES = 10

/** When there are too many: first one for each pair of entrance and goal, then the others, up to what can be read. */
export function readableRoutes(routes: StageRoute[]): StageRoute[] {
  if (routes.length <= MOST_ROUTES) return routes
  const seen = new Set<string>()
  const [first, others]: [StageRoute[], StageRoute[]] = [[], []]
  for (const r of routes) {
    const ends = JSON.stringify([r.parts[0]?.[0], r.parts.at(-1)?.at(-1), r.flying])
    ;(seen.has(ends) ? others : first).push(r)
    seen.add(ends)
  }
  return [...first, ...others].slice(0, MOST_ROUTES)
}

/** From here on operators of the other damage type do clearly better. */
export const HIGH_DEF = 800
export const HIGH_RES = 50

/** What to bring, from the numbers of the enemies. */
export function stageAdvice(detail: StageDetail, enemies: Record<string, Enemy>): string[] {
  const all = detail.enemies.flatMap((e) => {
    const enemy = enemies[e.id]
    const stats = statsOf(enemy, e.level, e.stats)
    return enemy && stats ? [{ ...e, enemy, stats }] : []
  })
  const names = (list: typeof all): string => {
    const unique = [...new Set(list.map((e) => e.enemy.name))]
    return unique.length > 3
      ? `${unique.slice(0, 3).join(', ')} and ${unique.length - 3} more`
      : unique.join(', ')
  }
  const advice: string[] = []
  const say = (list: typeof all, text: string): void => {
    if (list.length > 0) advice.push(`${text}: ${names(list)}.`)
  }
  say(
    all.filter((e) => e.enemy.kind === 'boss'),
    'Boss: keep your strongest skills for it'
  )
  say(
    all.filter((e) => e.enemy.flying),
    'Flying enemies cannot be blocked, bring Snipers or others that hit the air'
  )
  const armoured = all.filter((e) => e.stats.def >= HIGH_DEF)
  const resistant = all.filter((e) => e.stats.res >= HIGH_RES)
  const both = armoured.filter((e) => resistant.includes(e))
  say(both, 'High DEF and RES, bring True damage or strong burst')
  say(
    armoured.filter((e) => !both.includes(e)),
    'High DEF, use Arts damage'
  )
  say(
    resistant.filter((e) => !both.includes(e)),
    'High RES, use Physical damage'
  )
  const arts = all.filter((e) => e.enemy.arts)
  if (all.length > 0 && arts.length * 2 >= all.length)
    say(arts, 'Mostly Arts damage, DEF does not help: bring healing and RES')
  return advice
}
