/** Games the app was made for. */
export type OwnGameId = 'hsr' | 'zzz' | 'ak' | 'ef' | 'lc' | 'sp' | 'czn' | 'ww' | 'op' | 'fgo'
/** A game the person added: "x-" and its address on gacha.gg. */
export type AddedGameId = `x-${string}`
export type GameId = OwnGameId | AddedGameId
export type SourceKind =
  | 'characters'
  | 'tier'
  | 'build'
  | 'codes'
  | 'banners'
  | 'account'
  | 'farming'
  | 'materials'
  | 'stages'
  | 'squads'
  | 'videos'
  | 'skills'
  | 'costs'
  | 'bench'

/** `not-found`: the page is not there; `refused`: 403; `layout`: it is there but cannot be read any more. */
export type SourceErrorCode = 'not-found' | 'refused' | 'layout' | 'disabled' | 'unreachable'

export interface SourceState {
  providerId: string
  kind: SourceKind
  label: string
  state: 'fresh' | 'saved' | 'error'
  fetchedAt?: string
  error?: string
  errorCode?: SourceErrorCode
}

export interface Cached<T> {
  providerId: string
  sourceUrl: string
  fetchedAt: string
  data: T
}

export interface Look {
  name: string
  /** remote URL of the large image */
  picture: string
  /** the same figure, light enough for a button */
  small: string
}

export interface Character {
  id: string
  game: GameId
  name: string
  /** 0 when the source does not list it */
  rarity: number
  element?: string
  path?: string
  /** what it does in a team, in the words of the source, when the class does not say it */
  role?: string
  icon: string
  art: string
  card?: string
  /** remote URL of the large image */
  portrait?: string
  /** every figure of the character, the first being `portrait`: its Ascensions and costumes */
  looks?: Look[]
  /** other names of the same character, e.g. its costumes */
  aliases?: string[]
}

export interface TierEntry {
  characterId: string | null
  sourceName: string
  sourceIcon?: string
  tier: string
  role?: string
  /** what the source ranks, when it is one of the character's `aliases`; several when they share the tier */
  note?: string[]
  /** why this place is less certain than the others */
  doubt?: string
}

export interface TierList {
  /** set by resolveTier; missing = hsr */
  game?: GameId
  source: string
  sourceUrl: string
  modes: { mode: string; tiers: string[]; entries: TierEntry[] }[]
  /** ISO date (UTC) the source page says it was last updated */
  sourceUpdated?: string
  /** game version the source declares, e.g. "4.7" */
  version?: string
  /**
   * calculated by the app and still on trial: it has no say on the published lists. `checks`: what is worth a look
   * since the last time
   */
  experimental?: { about: string[]; basis: string; checks?: string[] }
}

/** A line of a build in the words of its game: "W-Engine", "Memory Fragments"... */
export interface BuildField {
  label: string
  values: string[]
}

export interface BuildVariant {
  name: string
  weapons: string[]
  sets: string[]
  planars: string[]
  mainStats: Record<string, string>
  subStats: string[]
  /** for the games other than Star Rail, in place of the lists above */
  fields?: BuildField[]
}

export interface Build {
  characterId: string
  source: string
  sourceUrl: string
  weapons: string[]
  sets: string[]
  planars: string[]
  mainStats: Record<string, string>
  subStats: string[]
  /** one entry per build on the source page; the fields above mirror variants[0] */
  variants: BuildVariant[]
  /** what is the same for every variant; only with the `fields` of the variants */
  fields?: BuildField[]
  skillPriority: string | null
  teams: { name: string; members: string[] }[]
  summary: string
  /** ISO date (UTC) the source page says it was last updated */
  sourceUpdated?: string
}

export interface Code {
  code: string
  rewards: string
  status: 'active' | 'uncertain'
  seenActiveIn: string[]
  seenExpiredIn: string[]
  /** when the newest source that lists it as active was read */
  lastSeen?: string
  /** ISO time its source says it stops working */
  expires?: string
}

export interface Stat {
  field: string
  name: string
  display: string
  /** the number itself, a share when it is one; missing in copies saved by older versions */
  value?: number
}

export interface ShowcaseCharacter {
  id: string
  name: string
  level: number
  rank: number
  element: { name: string; color: string }
  path: string
  icon: string
  preview: string
  portrait: string
  lightCone: {
    name: string
    level: number
    rank: number
    icon: string
    ascension?: number
  } | null
  ascension?: number
  /** level of each trace by its id, those of the skills included */
  traces?: Record<string, number>
  relics: { name: string; level: number; icon: string; main: Stat; subs: Stat[] }[]
  sets: { name: string; num: number }[]
  finalStats: Stat[]
  skills: { name: string; level: number; max: number }[]
}

export interface Showcase {
  game: GameId
  uid: string
  nickname: string
  level: number
  characters: ShowcaseCharacter[]
}
