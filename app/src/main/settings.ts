import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { z } from 'zod'
import type { GameId } from '../shared/types'

export interface Settings {
  theme: 'cinematico' | 'collezione' | 'tattico'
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
const settingsSchema = z.object({
  theme: z.enum(['cinematico', 'collezione', 'tattico']),
  uid: z.partialRecord(game, z.string()),
  owned: z.partialRecord(game, z.array(z.string())),
  disabledProviders: z.array(z.string()),
  lastGame: game
})

const defaults = (): Settings => structuredClone(DEFAULT_SETTINGS)

export async function loadSettings(file: string): Promise<Settings> {
  try {
    const parsed = settingsSchema.safeParse(JSON.parse(await readFile(file, 'utf8')))
    return parsed.success ? (parsed.data as Settings) : defaults()
  } catch {
    return defaults()
  }
}

export async function saveSettings(file: string, s: Settings): Promise<void> {
  await mkdir(dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.tmp`
  await writeFile(tmp, JSON.stringify(s, null, 2), 'utf8')
  await rename(tmp, file)
}
