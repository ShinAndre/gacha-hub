import { mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import type { z } from 'zod'
import { isDiskStuck } from '../shared/disk'
import { GAMES } from '../shared/games'
import { CachedSchema } from '../shared/schemas'
import type { Cached } from '../shared/types'
import { readCacheFile, writeCacheFile } from './files'

const fileFor = (dir: string, id: string): string => join(dir, `${id}.json`)

/**
 * null when missing or not valid for `schema`; an invalid file stays until good data replaces it. Throws when the disk
 * does not answer: a good copy may be there, so whoever would write the file must not take it for missing.
 */
export async function checkCache<T>(dir: string, id: string, schema: z.ZodType<T>): Promise<Cached<T> | null> {
  try {
    return CachedSchema(schema).parse(JSON.parse(await readCacheFile(fileFor(dir, id)))) as Cached<T>
  } catch (e) {
    if (isDiskStuck(e)) throw e
    return null
  }
}

/** The copy that can be shown right now: null also when the disk does not answer. */
export function readCache<T>(dir: string, id: string, schema: z.ZodType<T>): Promise<Cached<T> | null> {
  return checkCache(dir, id, schema).catch(() => null)
}

const OURS = new RegExp(`^(${GAMES.map((g) => g.id).join('|')})\\..+\\.json$`)

/**
 * Brings to `to` the files that earlier versions kept in `from`, which on Windows is also Chromium's own
 * cache folder: only ours are touched. Runs at every start, before anything reads the cache, so it goes on
 * after an interruption; where both folders have a file, the more recent one is kept.
 */
export function moveOldCache(from: string, to: string): void {
  let names: string[]
  try {
    names = readdirSync(from, { withFileTypes: true }).flatMap((f) => (f.isFile() && OURS.test(f.name) ? [f.name] : []))
  } catch {
    return // no old folder
  }
  for (const name of names) {
    const [old, moved] = [join(from, name), join(to, name)]
    try {
      const there = statSync(moved, { throwIfNoEntry: false })
      if (there && there.mtimeMs >= statSync(old).mtimeMs) {
        rmSync(old)
        continue
      }
      mkdirSync(to, { recursive: true })
      renameSync(old, moved)
    } catch (e) {
      console.error(`${name} not moved, trying again at the next start`, e)
    }
  }
}

export async function writeCache<T>(dir: string, c: Cached<T>): Promise<void> {
  await writeCacheFile(fileFor(dir, c.providerId), JSON.stringify(c))
}
