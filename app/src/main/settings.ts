import { AsyncLocalStorage } from 'node:async_hooks'
import { readFile } from 'node:fs/promises'
import { isAbsolute } from 'node:path'
import { z } from 'zod'
import type { GameId } from '../shared/types'
import { isPlaylistId, type MusicSource } from '../shared/music'
import { writeFileAtomic } from './files'

const THEME_IDS = ['cinematico', 'collezione', 'tattico', 'astral', 'jade', 'ruby'] as const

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

export interface Settings {
  theme: (typeof THEME_IDS)[number]
  uid: Partial<Record<GameId, string>>
  owned: Partial<Record<GameId, string[]>>
  disabledProviders: string[]
  lastGame: GameId
  music: MusicSettings
}

/** `music` is merged field by field, so a patch carries only what changes. */
export type SettingsPatch = Partial<Omit<Settings, 'music'>> & { music?: Partial<MusicSettings> }

export const DEFAULT_SETTINGS: Settings = {
  theme: 'cinematico',
  uid: {},
  owned: {},
  disabledProviders: [],
  lastGame: 'hsr',
  music: { enabled: false, volume: 50, dir: '', source: {}, customPlaylists: {} }
}

const game = z.enum(['hsr', 'zzz', 'ak', 'ef', 'bd2', 'sp', 'czn'])
const defaults = (): Settings => structuredClone(DEFAULT_SETTINGS)

const musicSource = z.enum(['local', 'youtube'])
const playlistId = z.string().refine(isPlaylistId)
const musicFields = {
  enabled: z.boolean(),
  volume: z.number().min(0).max(100),
  dir: z.string().refine((d) => d === '' || isAbsolute(d)),
  source: z.partialRecord(game, musicSource),
  customPlaylists: z.partialRecord(game, z.union([z.literal(''), playlistId]))
}

const fields = {
  theme: z.enum(THEME_IDS),
  uid: z.partialRecord(game, z.string()),
  owned: z.partialRecord(game, z.array(z.string())),
  disabledProviders: z.array(z.string()),
  lastGame: game,
  music: z.object(musicFields).partial().strict()
}
const patchSchema = z.object(fields).partial().strict()

/** Throws on invalid/unknown fields. */
export function validatePatch(patch: unknown): SettingsPatch {
  return patchSchema.parse(patch) as SettingsPatch
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

/** Same recovery inside `music`, down to the single game in `source` and `customPlaylists`. */
function loadMusic(raw: unknown): MusicSettings {
  const out = defaults().music
  if (!isRecord(raw)) return out
  for (const k of ['enabled', 'volume', 'dir'] as const) {
    const r = musicFields[k].safeParse(raw[k])
    if (r.success) Object.assign(out, { [k]: r.data })
  }
  const perGame = <T>(values: unknown, schema: z.ZodType<T>, into: Partial<Record<GameId, T>>): void => {
    if (!isRecord(values)) return
    for (const [g, v] of Object.entries(values)) {
      const [id, value] = [game.safeParse(g), schema.safeParse(v)]
      if (id.success && value.success) into[id.data] = value.data
    }
  }
  perGame(raw.source, musicSource, out.source)
  perGame(raw.customPlaylists, playlistId, out.customPlaylists)
  return out
}

/** Per-field recovery: an invalid field falls back to its default, valid ones are kept. */
export async function loadSettings(file: string): Promise<Settings> {
  const out = defaults()
  let raw: unknown
  try {
    raw = JSON.parse(await readFile(file, 'utf8'))
  } catch {
    return out
  }
  if (!isRecord(raw)) return out
  out.music = loadMusic(raw.music)
  for (const k of Object.keys(fields) as (keyof Settings)[]) {
    if (k === 'music') continue
    const r = fields[k].safeParse(raw[k])
    if (r.success) (out as unknown as Record<string, unknown>)[k] = r.data
  }
  return out
}

let writeQueue: Promise<unknown> = Promise.resolve()
/** Set while a queued task runs; `active` ends with it, for work the task left running. */
const running = new AsyncLocalStorage<{ active: boolean }>()

/**
 * Serialize a task after previously queued settings operations. Inside a queued task it runs at once:
 * the queue is already held, and waiting for it would never end.
 */
export function enqueueSettings<T>(task: () => Promise<T>): Promise<T> {
  if (running.getStore()?.active) return task()
  const turn = { active: true }
  const start = (): Promise<T> =>
    running.run(turn, async () => {
      try {
        return await task()
      } finally {
        turn.active = false
      }
    })
  const run = writeQueue.then(start, start)
  writeQueue = run.catch(() => undefined)
  return run
}

/** Resolves once nothing is queued any more, operations added meanwhile included. */
export async function settingsSettled(): Promise<void> {
  let seen: Promise<unknown>
  do {
    seen = writeQueue
    await seen
    // lets the callers of that operation queue the next one
    await new Promise((r) => setImmediate(r))
  } while (seen !== writeQueue)
}

export function saveSettings(file: string, s: Settings): Promise<void> {
  return enqueueSettings(() => writeFileAtomic(file, JSON.stringify(s, null, 2)))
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
    const cur = await loadSettings(file)
    const patch = given ?? validatePatch((rawPatch as (cur: Settings) => SettingsPatch)(cur))
    const next: Settings = {
      ...merge(cur, patch as Partial<Settings>),
      uid: merge(cur.uid, patch.uid),
      owned: merge(cur.owned, patch.owned),
      music: {
        ...merge(cur.music, patch.music),
        source: merge(cur.music.source, patch.music?.source),
        customPlaylists: merge(cur.music.customPlaylists, patch.music?.customPlaylists)
      }
    }
    for (const g of Object.keys(next.music.customPlaylists) as GameId[])
      if (!next.music.customPlaylists[g]) delete next.music.customPlaylists[g]
    await saveSettings(file, next)
    return next
  })
}
