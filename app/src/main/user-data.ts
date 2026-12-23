import { randomUUID } from 'node:crypto'
import { constants } from 'node:fs'
import {
  copyFile,
  link,
  mkdir,
  open,
  readFile,
  readdir,
  rename,
  rm,
  stat,
  writeFile
} from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { GAMES } from '../shared/games'
import { THEME_BACKGROUND } from '../shared/theme-background'
import { whileInUse } from './files'

/** Names of the files in the data folder. */
export const DATA_FILE = new RegExp(`^(${GAMES.map((g) => g.id).join('|')}|youtube)\\..+\\.json$`)
/** Pictures, and the notes about those the source does not have. */
const IMAGE_FILE = /^[0-9a-f]{40}\.[a-z]{3,4}(\.missing)?$/
/** End of the name of a file still being written. */
const HALF = /\.[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.tmp$/

/** Written once everything has been brought over: what is deleted later must not come back. */
const DONE = 'old-data-copied'
/** Longest wait before the app goes on, in ms; the copy continues meanwhile. */
const LIMIT = 3000

const given = new Map<string, string[]>()
/** Where to look for data saved before, the newest first, when the folder is not the usual one. */
export function setOldFolders(userData: string, folders: string[]): void {
  given.set(userData, folders)
}

/** Until version 1.0.0 the app was called "app", and so was its folder. */
export function oldFolders(userData: string): string[] {
  return (
    given.get(userData) ??
    (basename(userData) === 'gacha-hub' ? [join(dirname(userData), 'app')] : [])
  )
}

const names = async (dir: string, pattern: RegExp): Promise<string[]> =>
  (await readdir(dir).catch(() => [])).filter((n) => pattern.test(n))
const exists = (path: string): Promise<boolean> =>
  stat(path).then(
    () => true,
    () => false
  )

/** "app" is a name any program may use: ours is known by its settings, or by the files in its data folder. */
function isOurSettings(text: string): boolean {
  try {
    const s = JSON.parse(text) as Record<string, unknown> | null
    return (
      typeof s?.theme === 'string' &&
      Object.hasOwn(THEME_BACKGROUND, s.theme) &&
      GAMES.some((g) => g.id === s.lastGame) &&
      typeof s.owned === 'object'
    )
  } catch {
    return false
  }
}

/** The old settings are there but another program holds them. */
export class OldSettingsInUse extends Error {}

const hasOurData = async (old: string): Promise<boolean> =>
  (await names(join(old, 'data'), DATA_FILE)).length > 0

/** Text of the settings in the old folder, as long as they have not been copied; null when there are none of ours. */
export async function readOldSettings(userData: string): Promise<string | null> {
  if (await exists(join(userData, DONE))) return null
  for (const old of oldFolders(userData)) {
    const text = await settingsIn(old)
    if (text !== null) return text
  }
  return null
}

async function settingsIn(old: string): Promise<string | null> {
  try {
    const text = await whileInUse(() => readFile(join(old, 'settings.json'), 'utf8'))
    return isOurSettings(text) || (await hasOurData(old)) ? text : null
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT' || !(await hasOurData(old))) return null
    throw new OldSettingsInUse(
      'the settings of the earlier version are in use by another program',
      { cause: e }
    )
  }
}

/** Puts a finished file in its place, unless there is one already. */
async function place(tmp: string, to: string): Promise<void> {
  try {
    await link(tmp, to)
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'EEXIST') return
    // a disk without hard links
    if (!(await exists(to))) await rename(tmp, to)
  }
}

async function write(to: string, fill: (tmp: string) => Promise<void>): Promise<void> {
  const tmp = `${to}.${randomUUID()}.tmp`
  try {
    await fill(tmp)
    await place(tmp, to)
  } finally {
    await rm(tmp, { force: true }).catch(() => undefined)
  }
}

/**
 * Pictures being copied, by the folder they go to. Kept after the end: a request that had looked for the file just
 * before must still find it here.
 */
interface Copy {
  from: string
  stopped: boolean
  /** ends with the copy, or soon after it has been stopped */
  ended: Promise<void>
}
const copies = new Map<string, Copy>()

/** One file. Files are only ever replaced whole, never changed, so pictures can be hard links on the same disk. */
async function bringFile(source: string, target: string, linked: boolean): Promise<void> {
  if (
    linked &&
    (await link(source, target).then(
      () => true,
      () => false
    ))
  )
    return
  await write(target, (tmp) => copyFile(source, tmp, constants.COPYFILE_EXCL))
}

/**
 * Missing files of a folder. They can all be downloaded again, so one that cannot be copied is left out; false
 * when the disk is full.
 */
async function bringFolder(
  from: string,
  to: string,
  pattern: RegExp,
  copy?: Copy
): Promise<boolean> {
  const there = new Set(await names(to, pattern))
  const missing = (await names(from, pattern)).filter((n) => !there.has(n))
  if (missing.length > 0) await mkdir(to, { recursive: true })
  for (const name of missing) {
    if (copy?.stopped) break
    try {
      await bringFile(join(from, name), join(to, name), copy !== undefined)
    } catch (e) {
      console.error(`${name} not copied from the earlier version`, e)
      if ((e as NodeJS.ErrnoException).code === 'ENOSPC') return false
    }
  }
  return true
}

/** A picture asked for before its turn. True when it is now in its place, so there is nothing to download. */
export async function bringImage(path: string): Promise<boolean> {
  const copy = copies.get(dirname(path))
  if (!copy || copy.stopped) return false
  const source = join(copy.from, basename(path))
  if (!(await exists(source))) return false
  return bringFile(source, path, true).then(
    () => true,
    () => false
  )
}

/** For "Clear cache": the pictures still to be copied are not wanted any more, now or at the next start. */
export async function stopBringing(userData: string): Promise<void> {
  const copy = copies.get(join(userData, 'images'))
  if (!copy) return
  copy.stopped = true
  // the file being copied; a disk that hangs must not hold the button
  let timer: NodeJS.Timeout | undefined
  await Promise.race([copy.ended, new Promise<void>((done) => (timer = setTimeout(done, LIMIT)))])
  clearTimeout(timer)
}

/** What an interrupted copy has left. Nothing of ours is being written yet when this runs. */
async function removeHalves(dir: string): Promise<void> {
  for (const name of await names(dir, HALF))
    await rm(join(dir, name), { force: true }).catch(() => undefined)
}

/** Resolves when settings and data are there; the pictures, far larger, go on by themselves. */
async function bring(userData: string): Promise<void> {
  if (await exists(join(userData, DONE))) return
  const settings = await readOldSettings(userData).catch((e: unknown) => e as Error)
  let old: string | null = null
  for (const folder of oldFolders(userData))
    if (
      !old &&
      ((await hasOurData(folder)) || (await settingsIn(folder).catch(() => null)) !== null)
    )
      old = folder
  if (!old) return
  for (const dir of ['', 'data', 'images']) await removeHalves(join(userData, dir))
  let complete = !(settings instanceof Error)
  const file = join(userData, 'settings.json')
  if (typeof settings === 'string' && !(await exists(file)))
    await write(file, async (tmp) => {
      const handle = await open(tmp, 'wx')
      try {
        await handle.writeFile(settings)
        await handle.sync()
      } finally {
        await handle.close()
      }
    }).catch((e) => {
      console.error('settings not copied from the earlier version', e)
      complete = false
    })
  complete = (await bringFolder(join(old, 'data'), join(userData, 'data'), DATA_FILE)) && complete
  const images = join(userData, 'images')
  const copy: Copy = { from: join(old, 'images'), stopped: false, ended: Promise.resolve() }
  copies.set(images, copy)
  copy.ended = bringFolder(copy.from, images, IMAGE_FILE, copy)
    // otherwise the next start goes on from here
    .then((all) =>
      all && complete
        ? writeFile(join(userData, DONE), `Settings, data and images were copied from ${old}\n`)
        : undefined
    )
    .catch((e) => console.error('pictures of the earlier version not copied', e))
}

/**
 * Copies what the app had saved in an earlier folder, once; that folder is never changed. Never fails and never
 * waits long: until the settings are copied, loadSettings and updateSettings read the old ones.
 */
export async function bringOldData(userData: string): Promise<void> {
  if (oldFolders(userData).length === 0) return
  let timer: NodeJS.Timeout | undefined
  await Promise.race([
    bring(userData).catch((e) => console.error('data of the earlier version not copied', e)),
    new Promise<void>((done) => (timer = setTimeout(done, LIMIT)))
  ])
  clearTimeout(timer)
}
