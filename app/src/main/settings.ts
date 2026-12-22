import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute } from 'node:path'
import { z } from 'zod'
import type { GameId } from '../shared/types'
import type { MusicSource } from '../shared/music'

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
  music: { enabled: false, volume: 50, dir: '', source: {} }
}

const game = z.enum(['hsr', 'zzz', 'ak', 'ef', 'bd2', 'sp', 'czn'])
const defaults = (): Settings => structuredClone(DEFAULT_SETTINGS)

const musicSource = z.enum(['local', 'youtube'])
const musicFields = {
  enabled: z.boolean(),
  volume: z.number().min(0).max(100),
  dir: z.string().refine((d) => d === '' || isAbsolute(d)),
  source: z.partialRecord(game, musicSource)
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

/** Same recovery inside `music`, down to the single game in `source`. */
function loadMusic(raw: unknown): MusicSettings {
  const out = defaults().music
  if (!isRecord(raw)) return out
  for (const k of ['enabled', 'volume', 'dir'] as const) {
    const r = musicFields[k].safeParse(raw[k])
    if (r.success) Object.assign(out, { [k]: r.data })
  }
  if (isRecord(raw.source))
    for (const [g, v] of Object.entries(raw.source)) {
      const [id, source] = [game.safeParse(g), musicSource.safeParse(v)]
      if (id.success && source.success) out.source[id.data] = source.data
    }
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
let tmpCounter = 0

/** Serialize a task after previously queued settings operations. */
export function enqueueSettings<T>(task: () => Promise<T>): Promise<T> {
  const run = writeQueue.then(task, task)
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
  return enqueueSettings(async () => {
    await mkdir(dirname(file), { recursive: true })
    const tmp = `${file}.${process.pid}.${Date.now()}.${tmpCounter++}.tmp`
    await writeFile(tmp, JSON.stringify(s, null, 2), 'utf8')
    await rename(tmp, file)
  })
}

/** Validate patch, merge uid/owned/music per key, save. Atomic w.r.t. other updates. */
export async function updateSettings(file: string, rawPatch: unknown): Promise<Settings> {
  const patch = validatePatch(rawPatch)
  return enqueueSettings(async () => {
    const cur = await loadSettings(file)
    const next: Settings = {
      ...cur,
      ...patch,
      uid: { ...cur.uid, ...(patch.uid ?? {}) },
      owned: { ...cur.owned, ...(patch.owned ?? {}) },
      music: {
        ...cur.music,
        ...patch.music,
        source: { ...cur.music.source, ...patch.music?.source }
      }
    }
    await mkdir(dirname(file), { recursive: true })
    const tmp = `${file}.${process.pid}.${Date.now()}.${tmpCounter++}.tmp`
    await writeFile(tmp, JSON.stringify(next, null, 2), 'utf8')
    await rename(tmp, file)
    return next
  })
}
