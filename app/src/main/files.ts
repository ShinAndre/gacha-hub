import { randomUUID } from 'node:crypto'
import { mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

/** Windows, while another program has the file open. */
const IN_USE = ['EPERM', 'EACCES', 'EBUSY']
const codeOf = (e: unknown): string => (e as NodeJS.ErrnoException).code ?? ''

const READ_ATTEMPTS = 8
/** Tries again for about a second and a half while the file is in use, then throws. */
export async function whileInUse<T>(task: () => Promise<T>): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await task()
    } catch (e) {
      if (i === READ_ATTEMPTS || !IN_USE.includes(codeOf(e))) throw e
      await new Promise((done) => setTimeout(done, 50 * i))
    }
  }
}

const ATTEMPTS = 5
/** ENOENT: something removed the folder between two steps. */
const PASSING = ['ENOENT', ...IN_USE]

/** By folder: writes in progress, and the removal that new writes wait for. */
const writes = new Map<string, Set<Promise<void>>>()
const removals = new Map<string, Promise<void>>()

/**
 * Removes a folder of files written with writeFileAtomic. Windows refuses while files keep arriving, so
 * the writes in progress end first and later ones start after it, in a new folder.
 */
export function removeFolder(dir: string): Promise<void> {
  const earlier = removals.get(dir)
  const run = (async () => {
    await earlier?.catch(() => undefined)
    await Promise.allSettled(writes.get(dir) ?? [])
    // a file may still be open for reading
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  })()
  removals.set(dir, run)
  const end = (): void => {
    if (removals.get(dir) === run) removals.delete(dir)
  }
  run.then(end, end)
  return run
}

/** Writes next to the target, then renames: readers see the old file or the new one, never half of it. */
export async function writeFileAtomic(path: string, data: string | Buffer): Promise<void> {
  const dir = dirname(path)
  for (let r = removals.get(dir); r; r = removals.get(dir)) await r.catch(() => undefined)
  const current = writes.get(dir) ?? new Set()
  writes.set(dir, current)
  const run = writeAndRename(path, data)
  current.add(run)
  try {
    await run
  } finally {
    current.delete(run)
    if (current.size === 0 && writes.get(dir) === current) writes.delete(dir)
  }
}

async function writeAndRename(path: string, data: string | Buffer): Promise<void> {
  const tmp = `${path}.${randomUUID()}.tmp`
  for (let i = 1; ; i++) {
    try {
      await mkdir(dirname(path), { recursive: true })
      await writeFile(tmp, data)
      return await rename(tmp, path)
    } catch (e) {
      await rm(tmp, { force: true }).catch(() => undefined)
      if (i === ATTEMPTS || !PASSING.includes(codeOf(e))) throw e
      await new Promise((done) => setTimeout(done, 20 * i))
    }
  }
}
