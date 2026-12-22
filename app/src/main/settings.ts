import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { z } from 'zod'
import type { GameId } from '../shared/types'

const THEME_IDS = ['cinematico', 'collezione', 'tattico', 'astral', 'jade', 'ruby'] as const

export interface Settings {
  theme: (typeof THEME_IDS)[number]
  uid: Partial<Record<GameId, string>>
  owned: Partial<Record<GameId, string[]>>
  disabledProviders: string[]
  lastGame: GameId
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'cinematico',
  uid: {},
  owned: {},
  disabledProviders: [],
  lastGame: 'hsr'
}

const game = z.enum(['hsr', 'zzz', 'ak', 'ef', 'bd2', 'sp', 'czn'])
const defaults = (): Settings => structuredClone(DEFAULT_SETTINGS)

const fields = {
  theme: z.enum(THEME_IDS),
  uid: z.partialRecord(game, z.string()),
  owned: z.partialRecord(game, z.array(z.string())),
  disabledProviders: z.array(z.string()),
  lastGame: game
}
const patchSchema = z.object(fields).partial().strict()

/** Throws on invalid/unknown fields. */
export function validatePatch(patch: unknown): Partial<Settings> {
  return patchSchema.parse(patch) as Partial<Settings>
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
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out
  for (const k of Object.keys(fields) as (keyof Settings)[]) {
    const r = fields[k].safeParse((raw as Record<string, unknown>)[k])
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

export function saveSettings(file: string, s: Settings): Promise<void> {
  return enqueueSettings(async () => {
    await mkdir(dirname(file), { recursive: true })
    const tmp = `${file}.${process.pid}.${Date.now()}.${tmpCounter++}.tmp`
    await writeFile(tmp, JSON.stringify(s, null, 2), 'utf8')
    await rename(tmp, file)
  })
}

/** Validate patch, merge uid/owned per game key, save. Atomic w.r.t. other updates. */
export async function updateSettings(file: string, rawPatch: unknown): Promise<Settings> {
  const patch = validatePatch(rawPatch)
  return enqueueSettings(async () => {
    const cur = await loadSettings(file)
    const next: Settings = {
      ...cur,
      ...patch,
      uid: { ...cur.uid, ...(patch.uid ?? {}) },
      owned: { ...cur.owned, ...(patch.owned ?? {}) }
    }
    await mkdir(dirname(file), { recursive: true })
    const tmp = `${file}.${process.pid}.${Date.now()}.${tmpCounter++}.tmp`
    await writeFile(tmp, JSON.stringify(next, null, 2), 'utf8')
    await rename(tmp, file)
    return next
  })
}
