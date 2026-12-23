import { randomUUID } from 'node:crypto'
import { mkdir, open, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { DISK_STUCK } from '../shared/disk'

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

/** Longest waits of removeFolder, in ms: for the files being written, and for the deletion of a large folder. */
export const CLEAR_LIMITS = { writes: 10_000, removal: 60_000 }
/** Longest wait for one file of the cache, in ms. */
export const CACHE_LIMIT = { ms: 5000 }

/** Fails after `ms`. The operation itself cannot be stopped: it may still end later. */
export async function within<T>(ms: number, what: string, operation: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_, fail) => {
    timer = setTimeout(() => fail(new Error(`${what}: ${DISK_STUCK}`)), ms)
  })
  try {
    return await Promise.race([operation, limit])
  } finally {
    clearTimeout(timer)
  }
}

/** By folder: writes in progress, and the removal that new writes wait for. */
const writes = new Map<string, Set<Promise<void>>>()
const removals = new Map<string, Promise<void>>()
/** Deletions running right now, also when the removal has already given up waiting. */
const deleting = new Map<string, Promise<void>>()
/** By file: the last write asked for, until it has ended. */
const lastWrite = new Map<string, Promise<void>>()

/** The deletion of a folder that goes on after removeFolder has given up; undefined when there is none. */
export const pendingDeletion = (dir: string): Promise<void> | undefined => deleting.get(dir)

/** What is written during a deletion that hangs could be deleted by it later. */
function refuseWhileDeleting(dir: string): void {
  if (deleting.has(dir)) throw new Error(`${dir} is still being deleted: ${DISK_STUCK}`)
}

/**
 * Removes a folder of files written with writeFileAtomic. Windows refuses while files keep arriving, so
 * the writes in progress end first and later ones start after it, in a new folder. Never waits for ever:
 * if a write hangs nothing is deleted.
 */
export function removeFolder(dir: string): Promise<void> {
  const earlier = removals.get(dir)
  const run = (async () => {
    await earlier?.catch(() => undefined)
    refuseWhileDeleting(dir)
    await within(
      CLEAR_LIMITS.writes,
      `${dir} is still being written`,
      Promise.allSettled(writes.get(dir) ?? [])
    )
    // a file may still be open for reading
    const removal = rm(dir, {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 100
    }).finally(() => deleting.delete(dir))
    deleting.set(dir, removal)
    await within(CLEAR_LIMITS.removal, `${dir} is still being deleted`, removal)
  })()
  removals.set(dir, run)
  const end = (): void => {
    if (removals.get(dir) === run) removals.delete(dir)
  }
  run.then(end, end)
  return run
}

/**
 * Writes next to the target, then renames: readers see the old file or the new one, never half of it. Writes of
 * the same file go one after the other; one that has waited is left out when a newer one is there. With `sync` the
 * content is on the disk before the rename, which a power cut could otherwise leave with an empty file.
 */
export async function writeFileAtomic(
  path: string,
  data: string | Buffer,
  sync = false
): Promise<void> {
  const dir = dirname(path)
  for (let r = removals.get(dir); r; r = removals.get(dir)) await r.catch(() => undefined)
  refuseWhileDeleting(dir)
  const current = writes.get(dir) ?? new Set()
  writes.set(dir, current)
  const earlier = lastWrite.get(path)
  const run: Promise<void> = earlier
    ? earlier
        .catch(() => undefined)
        .then(() => (lastWrite.get(path) === run ? writeAndRename(path, data, sync) : undefined))
    : writeAndRename(path, data, sync)
  lastWrite.set(path, run)
  current.add(run)
  try {
    await run
  } finally {
    if (lastWrite.get(path) === run) lastWrite.delete(path)
    current.delete(run)
    if (current.size === 0 && writes.get(dir) === current) writes.delete(dir)
  }
}

/**
 * writeFileAtomic for the files of the cache, which the app can do without: does not wait for ever. A write given
 * up here may still end later, before any newer one of the same file, and removeFolder keeps waiting for it.
 */
export function writeCacheFile(path: string, data: string | Buffer): Promise<void> {
  return within(CACHE_LIMIT.ms, `${path} is still being written`, writeFileAtomic(path, data))
}

/** Text of a file of the cache; does not wait for ever either. */
export function readCacheFile(path: string): Promise<string> {
  return within(CACHE_LIMIT.ms, `${path} is still being read`, readFile(path, 'utf8'))
}

async function writeSynced(path: string, data: string | Buffer): Promise<void> {
  const file = await open(path, 'w')
  try {
    await file.writeFile(data)
    await file.sync()
  } finally {
    await file.close()
  }
}

async function writeAndRename(path: string, data: string | Buffer, sync: boolean): Promise<void> {
  const tmp = `${path}.${randomUUID()}.tmp`
  for (let i = 1; ; i++) {
    try {
      await mkdir(dirname(path), { recursive: true })
      await (sync ? writeSynced : writeFile)(tmp, data)
      return await rename(tmp, path)
    } catch (e) {
      await rm(tmp, { force: true }).catch(() => undefined)
      if (i === ATTEMPTS || !PASSING.includes(codeOf(e))) throw e
      await new Promise((done) => setTimeout(done, 20 * i))
    }
  }
}
