import { AsyncLocalStorage } from 'node:async_hooks'
import { constants } from 'node:fs'
import { copyFile, readFile, readdir } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join } from 'node:path'
import { z } from 'zod'
import { GAMES } from '../shared/games'
import type { GameId, OwnGameId } from '../shared/types'
import { setAddedGames, type AddedGame } from '../shared/added-games'
import { isAddedId } from '../shared/added-id'
import { AddedGameIdSchema, BenchPairSchema, FgoPairSchema, GameIdSchema } from '../shared/schemas'
import type { BenchPair } from '../shared/bench'
import type { FgoPair } from '../shared/fgo-bench'
import { CARD_GAMES, MOST_CARDS, type CardGame } from '../shared/over-game'
import { isPlaylistId, type MusicSource } from '../shared/music'
import { whileInUse, writeFileAtomic } from './files'
import { OldSettingsInUse, readOldSettings } from './user-data'

const THEME_IDS = [
  'cinematico',
  'collezione',
  'tattico',
  'astral',
  'jade',
  'ruby',
  // the animated ones (shared/game-themes.ts)
  'express',
  'eridu',
  'rhodes',
  'endfield',
  'mephisto',
  'silver',
  'chaos',
  'solaris',
  'mirsha',
  'chaldea'
] as const

export interface MusicSettings {
  /** music was playing: it resumes at the next start */
  enabled: boolean
  /** 0-100 */
  volume: number
  /** folder with one subfolder per game; '' is the default one */
  dir: string
  /** source picked per game; missing means automatic */
  source: Partial<Record<GameId, MusicSource>>
  /** id of the user's own YouTube playlist per game; in a patch '' removes it */
  customPlaylists: Partial<Record<GameId, string>>
}

/** Every page, only another game, never. */
export const PAGE_EFFECTS = ['always', 'game', 'never'] as const

export interface Settings {
  theme: (typeof THEME_IDS)[number]
  /** each of the games of the app is shown in its own animated theme; the others in `theme` */
  followGame: boolean
  /** the light version of the animated themes */
  light: boolean
  /** the animated themes move */
  motion: boolean
  /** when the effect of the animated theme covers a change of page */
  pageEffect: (typeof PAGE_EFFECTS)[number]
  /** a page fades into the next one */
  pageFade: boolean
  /** cards and lists come in one after the other */
  listMotion: boolean
  /** the animation at the start */
  intro: boolean
  /** a voice says the name of the app during it */
  introVoice: boolean
  uid: Partial<Record<GameId, string>>
  owned: Partial<Record<GameId, string[]>>
  disabledProviders: string[]
  lastGame: GameId
  /** ids of the Arknights operators in use, for the help over the game */
  akTeam?: string[]
  /** that help opens by itself with the game; missing means yes */
  akLive?: boolean
  /** ids of the characters in the window over each game */
  overlayTeam?: Partial<Record<GameId, string[]>>
  /** games whose warning before that window is not shown any more */
  overlayAccepted?: CardGame[]
  /** builds being tested, by game and character (`hsr:1308`) */
  bench?: Record<string, BenchPair>
  /** the same for Fate/Grand Order, which has other things to choose (`fgo:284`) */
  fgoBench?: Record<string, FgoPair>
  /** games added to those of the app */
  games: AddedGame[]
  music: MusicSettings
}

/** `music` is merged field by field, so a patch carries only what changes. */
export type SettingsPatch = Partial<Omit<Settings, 'music'>> & { music?: Partial<MusicSettings> }

export const DEFAULT_SETTINGS: Settings = {
  theme: 'cinematico',
  followGame: true,
  light: false,
  motion: true,
  pageEffect: 'always',
  pageFade: true,
  listMotion: true,
  intro: true,
  introVoice: true,
  uid: {},
  owned: {},
  disabledProviders: [],
  lastGame: 'hsr',
  games: [],
  music: { enabled: false, volume: 50, dir: '', source: {}, customPlaylists: {} }
}

const game = GameIdSchema
const addedGame = z.object({
  id: AddedGameIdSchema,
  name: z.string().trim().min(1).max(80),
  color: z.string().regex(/^#[0-9a-f]{6}$/i)
})
const defaults = (): Settings => structuredClone(DEFAULT_SETTINGS)

const musicSource = z.enum(['local', 'youtube'])
const playlistId = z.string().refine(isPlaylistId)
const musicFields = {
  enabled: z.boolean(),
  volume: z.number().min(0).max(100),
  dir: z.string().refine((d) => d === '' || isAbsolute(d)),
  source: z.record(game, musicSource),
  customPlaylists: z.record(game, z.union([z.literal(''), playlistId]))
}

const benchKey = z.string().regex(/^[\w-]+:[\w-]+$/)

const fields = {
  theme: z.enum(THEME_IDS),
  followGame: z.boolean(),
  light: z.boolean(),
  motion: z.boolean(),
  pageEffect: z.enum(PAGE_EFFECTS),
  pageFade: z.boolean(),
  listMotion: z.boolean(),
  intro: z.boolean(),
  introVoice: z.boolean(),
  uid: z.record(game, z.string()),
  owned: z.record(game, z.array(z.string())),
  disabledProviders: z.array(z.string()),
  lastGame: game,
  akTeam: z.array(z.string()).max(13),
  akLive: z.boolean(),
  overlayAccepted: z.array(z.enum(CARD_GAMES)),
  overlayTeam: z.record(game, z.array(z.string()).max(MOST_CARDS)),
  bench: z.record(benchKey, BenchPairSchema),
  fgoBench: z.record(benchKey, FgoPairSchema),
  games: z.array(addedGame),
  music: z.object(musicFields).partial().strict()
}
const patchSchema = z.object(fields).partial().strict()

/** Throws on invalid/unknown fields. */
export function validatePatch(patch: unknown): SettingsPatch {
  return patchSchema.parse(patch) as SettingsPatch
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

/** Game by game: one that cannot be read does not take the others with it. */
function perGame<T>(values: unknown, schema: z.ZodType<T>): Partial<Record<GameId, T>> {
  const out: Partial<Record<GameId, T>> = {}
  if (!isRecord(values)) return out
  for (const [g, v] of Object.entries(values)) {
    const [id, value] = [game.safeParse(g), schema.safeParse(v)]
    if (id.success && value.success) out[id.data] = value.data
  }
  return out
}

/** Same recovery inside `music`, down to the single game in `source` and `customPlaylists`. */
function loadMusic(raw: unknown): MusicSettings {
  const out = defaults().music
  if (!isRecord(raw)) return out
  for (const k of ['enabled', 'volume', 'dir'] as const) {
    const r = musicFields[k].safeParse(raw[k])
    if (r.success) Object.assign(out, { [k]: r.data })
  }
  out.source = perGame(raw.source, musicSource)
  out.customPlaylists = perGame(raw.customPlaylists, playlistId)
  return out
}

/**
 * Null when the file does not exist, not even under the old name of the app (`imported`). Any other failure is thrown: it must
 * never pass for an empty file.
 */
async function readSettings(
  file: string
): Promise<{ raw: unknown; damaged: boolean; imported: boolean } | null> {
  let text: string
  let imported = false
  try {
    text = await whileInUse(() => readFile(file, 'utf8'))
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e
    const old = await readOldSettings(dirname(file))
    if (old === null) return null
    text = old
    imported = true
  }
  try {
    const raw: unknown = JSON.parse(text)
    return { raw, damaged: !isRecord(raw) || hasInvalid(raw), imported }
  } catch {
    return { raw: null, damaged: true, imported }
  }
}

/** Some field is there with a value that falls back to its default. Missing and unknown ones do not count. */
function hasInvalid(raw: Record<string, unknown>): boolean {
  const invalid = (schema: z.ZodType, v: unknown): boolean =>
    v !== undefined && !schema.safeParse(v).success
  const { music } = raw
  if (Object.entries(fields).some(([k, schema]) => k !== 'music' && invalid(schema, raw[k])))
    return true
  if (music === undefined) return false
  if (!isRecord(music)) return true
  // these recover game by game, and unknown games do not count
  const perGame: Record<string, z.ZodType> = {
    source: musicSource,
    customPlaylists: playlistId.or(z.literal(''))
  }
  return Object.entries(musicFields).some(([k, schema]) => {
    const values = music[k]
    if (!(k in perGame) || values === undefined) return invalid(schema, values)
    if (!isRecord(values)) return true
    return Object.entries(values).some(
      ([g, v]) => game.safeParse(g).success && invalid(perGame[k], v)
    )
  })
}

/** Copy of a damaged file, made before it is replaced: one for each different content. */
async function keepDamaged(file: string): Promise<void> {
  const copy = `${file}.bad`
  const content = await readFile(file)
  const copies = (await readdir(dirname(file))).filter((n) => n.startsWith(basename(copy)))
  for (const n of copies) if ((await readFile(join(dirname(file), n))).equals(content)) return
  const date = new Date().toISOString().replace(/:/g, '-')
  await copyFile(file, copies.length ? `${copy}.${date}` : copy, constants.COPYFILE_EXCL)
}

/**
 * Per-field recovery: an invalid field falls back to its default, valid ones are kept.
 * Defaults for a missing or damaged file; throws when the file is there but cannot be read. Settings still to be
 * copied from the old folder do not hold the app: defaults meanwhile, and updateSettings saves nothing over them.
 */
export async function loadSettings(file: string): Promise<Settings> {
  try {
    const settings = fromRaw((await readSettings(file))?.raw)
    setAddedGames(settings.games)
    return settings
  } catch (e) {
    if (!(e instanceof OldSettingsInUse)) throw e
    console.error('defaults for now', e)
    return defaults()
  }
}

/** Whether loadSettings gives defaults only because another program holds the settings of the earlier version. */
export function waitingForOldSettings(file: string): Promise<boolean> {
  return readSettings(file).then(
    () => false,
    (e) => e instanceof OldSettingsInUse
  )
}

/** Games the person could add, and that the app has of its own since: what was saved of them goes on. */
const ADOPTED = new Map<string, OwnGameId>([
  ['x-outerplane', 'op'],
  ['x-fate-grand-order', 'fgo']
])
/** Games whose characters all had another id: which ones were chosen cannot be told any more. */
const OTHER_IDS = new Set<OwnGameId>(['fgo'])
/** Characters whose id was another one with the old source. */
const RENAMED = new Map([['holy-night-s-blessing-dianne', 'holy-nights-blessing-dianne']])

function adopt(raw: Record<string, unknown>): Record<string, unknown> {
  const out = structuredClone(raw)
  const records = [out.uid, out.owned, out.overlayTeam]
  if (isRecord(out.music)) records.push(out.music.source, out.music.customPlaylists)
  for (const [old, id] of ADOPTED) {
    for (const values of records.filter(isRecord)) {
      if (!Object.hasOwn(values, old)) continue
      const value = values[old]
      delete values[old]
      if (Array.isArray(value) && OTHER_IDS.has(id)) continue
      const saved = Array.isArray(value) ? value.map((c) => RENAMED.get(c) ?? c) : value
      if (!Object.hasOwn(values, id)) values[id] = saved
    }
    if (out.lastGame === old) out.lastGame = id
    if (Array.isArray(out.disabledProviders))
      out.disabledProviders = out.disabledProviders.map((p) =>
        typeof p === 'string' && p.startsWith(`${old}.`) ? id + p.slice(old.length) : p
      )
    if (Array.isArray(out.games)) out.games = out.games.filter((g) => !isRecord(g) || g.id !== old)
  }
  return out
}

function fromRaw(saved: unknown): Settings {
  const out = defaults()
  if (!isRecord(saved)) return out
  const raw = adopt(saved)
  out.music = loadMusic(raw.music)
  for (const k of Object.keys(fields) as (keyof Settings)[]) {
    if (k === 'music') continue
    const r = fields[k].safeParse(raw[k])
    if (r.success) (out as unknown as Record<string, unknown>)[k] = r.data
  }
  out.uid = perGame(raw.uid, z.string())
  out.owned = perGame(raw.owned, z.array(z.string()))
  if (raw.overlayTeam !== undefined)
    out.overlayTeam = perGame(raw.overlayTeam, z.array(z.string()).max(MOST_CARDS))
  const readable = <T>(values: object, schema: z.ZodType<T>): Record<string, T> =>
    Object.fromEntries(
      Object.entries(values).flatMap(([id, pair]) => {
        const r = schema.safeParse(pair)
        return r.success ? [[id, r.data]] : []
      })
    )
  if (isRecord(raw.bench)) out.bench = readable(raw.bench, BenchPairSchema)
  if (isRecord(raw.fgoBench)) out.fgoBench = readable(raw.fgoBench, FgoPairSchema)
  // one by one, for the same reason
  const games = (Array.isArray(raw.games) ? raw.games : []).flatMap((g) => {
    const r = addedGame.safeParse(g)
    return r.success ? [r.data] : []
  })
  out.games = games.filter((g, i) => games.findIndex((o) => o.id === g.id) === i)
  if (isAddedId(out.lastGame) && !out.games.some((g) => g.id === out.lastGame))
    out.lastGame = DEFAULT_SETTINGS.lastGame
  return out
}

/** A queue of operations; `last` is the latest one. */
interface Queue {
  active: boolean
  last: Promise<unknown>
}
const mainQueue: Queue = { active: true, last: Promise.resolve() }
/** Queue of the running task, for the operations it starts; `active` ends with the task. */
const running = new AsyncLocalStorage<Queue>()

/**
 * Serialize a task after previously queued settings operations. Those started inside a queued task go in
 * a queue of its own, one at a time: the main one is held by the task, and waiting for it would never end.
 */
export function enqueueSettings<T>(task: () => Promise<T>): Promise<T> {
  const current = running.getStore()
  const queue = current?.active ? current : mainQueue
  const turn: Queue = { active: true, last: Promise.resolve() }
  const start = (): Promise<T> =>
    running.run(turn, async () => {
      try {
        return await task()
      } finally {
        // operations the task did not wait for
        for (let seen; seen !== turn.last;) await (seen = turn.last)
        turn.active = false
      }
    })
  const run = queue.last.then(start, start)
  queue.last = run.catch(() => undefined)
  return run
}

/** Resolves once nothing is queued any more, operations added meanwhile included. */
export async function settingsSettled(): Promise<void> {
  let seen: Promise<unknown>
  do {
    seen = mainQueue.last
    await seen
    // lets the callers of that operation queue the next one
    await new Promise((r) => setImmediate(r))
  } while (seen !== mainQueue.last)
}

/** Synced: the owned characters exist nowhere else. */
const writeSettings = (file: string, s: Settings): Promise<void> =>
  writeFileAtomic(file, JSON.stringify(s, null, 2), true)

export function saveSettings(file: string, s: Settings): Promise<void> {
  return enqueueSettings(() => writeSettings(file, s))
}

/** What goes from a computer to a phone and back: everything but what is about the device itself. */
export function toShare({ music, ...rest }: Settings): string {
  const { source, customPlaylists } = music
  return JSON.stringify({ app: 'gacha-hub', ...rest, music: { source, customPlaylists } }, null, 2)
}

/** The change a shared file asks for; also the settings file itself is good. Throws when it is another kind of file. */
export function fromShared(text: string): SettingsPatch {
  let raw: unknown
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch {
    raw = null
  }
  const ours =
    isRecord(raw) && (raw.app === 'gacha-hub' || fields.theme.safeParse(raw.theme).success)
  if (!ours || !isRecord(raw) || !isRecord(raw.owned))
    throw new Error('This file has no data of Gacha Hub.')
  const { music, ...rest } = fromRaw(raw)
  // what a game does not have in the file, it has not afterwards either
  const all = <T>(value: T): Record<string, T> =>
    Object.fromEntries(GAMES.map((g) => [g.id, value]))
  return {
    ...rest,
    uid: { ...all(''), ...rest.uid },
    owned: { ...all([]), ...rest.owned },
    ...(rest.overlayTeam && { overlayTeam: { ...all([]), ...rest.overlayTeam } }),
    music: { source: music.source, customPlaylists: { ...all(''), ...music.customPlaylists } }
  }
}

/** `over` on top of `base`; a key that is present but undefined changes nothing. */
const merge = <T extends object>(base: T, over: Partial<T> = {}): T => ({
  ...base,
  ...Object.fromEntries(Object.entries(over).filter(([, v]) => v !== undefined))
})

/**
 * Validate patch, merge uid/owned/music per key, save. Atomic w.r.t. other updates.
 * A patch that depends on the current settings is a function of them, called inside the update.
 */
export async function updateSettings(
  file: string,
  rawPatch: object | ((cur: Settings) => SettingsPatch)
): Promise<Settings> {
  const given = typeof rawPatch === 'function' ? null : validatePatch(rawPatch)
  return enqueueSettings(async () => {
    const read = await readSettings(file)
    const cur = fromRaw(read?.raw)
    const patch = given ?? validatePatch((rawPatch as (cur: Settings) => SettingsPatch)(cur))
    const next: Settings = {
      ...merge(cur, patch as Partial<Settings>),
      uid: merge(cur.uid, patch.uid),
      owned: merge(cur.owned, patch.owned),
      ...(patch.overlayTeam && {
        overlayTeam: merge(cur.overlayTeam ?? {}, patch.overlayTeam)
      }),
      ...(patch.bench && { bench: merge(cur.bench ?? {}, patch.bench) }),
      ...(patch.fgoBench && { fgoBench: merge(cur.fgoBench ?? {}, patch.fgoBench) }),
      music: {
        ...merge(cur.music, patch.music),
        source: merge(cur.music.source, patch.music?.source),
        customPlaylists: merge(cur.music.customPlaylists, patch.music?.customPlaylists)
      }
    }
    for (const g of Object.keys(next.music.customPlaylists) as GameId[])
      if (!next.music.customPlaylists[g]) delete next.music.customPlaylists[g]
    // damaged old settings stay in the old folder anyway
    if (read?.damaged && !read.imported) await keepDamaged(file)
    // straight to the disk: this is a turn of the queue already
    await writeSettings(file, next)
    setAddedGames(next.games)
    return next
  })
}
