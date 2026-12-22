import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { z } from 'zod'
import { CachedSchema } from '../shared/schemas'
import type { Cached } from '../shared/types'
import { writeFileAtomic } from './files'

const fileFor = (dir: string, id: string): string => join(dir, `${id}.json`)

/** null when missing or not valid for `schema`; an invalid file stays until good data replaces it. */
export async function readCache<T>(dir: string, id: string, schema: z.ZodType<T>): Promise<Cached<T> | null> {
  try {
    return CachedSchema(schema).parse(JSON.parse(await readFile(fileFor(dir, id), 'utf8'))) as Cached<T>
  } catch {
    return null
  }
}

export async function writeCache<T>(dir: string, c: Cached<T>): Promise<void> {
  await writeFileAtomic(fileFor(dir, c.providerId), JSON.stringify(c))
}
