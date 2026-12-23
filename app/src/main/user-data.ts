import { randomUUID } from 'node:crypto'
import { constants } from 'node:fs'
import { copyFile, link, mkdir, open, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { GAMES } from '../shared/games'
import { THEME_BACKGROUND } from '../shared/theme-background'
import { whileInUse } from './files'

/** Names of the files in the data folder. */
export const DATA_FILE = new RegExp(`^(${GAMES.map((g) => g.id).join('|')}|youtube)\\..+\\.json$`)
const IMAGE_FILE = /^[0-9a-f]{40}\.[a-z]{3,4}$/

/** Written once everything has been brought over: what is deleted later must not come back. */
const DONE = 'old-data-copied'
/** Longest wait before the app goes on, in ms; the copy continues meanwhile. */
const LIMIT = 3000

/** Until version 1.0.0 the app was called "app", and so was its folder. */
export function oldFolder(userData: string): string | null {
  return basename(userData) === 'gacha-hub' ? join(dirname(userData), 'app') : null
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

/** Text of the settings in the old folder, as long as they have not been copied; null when there are none of ours. */
export async function readOldSettings(userData: string): Promise<string | null> {
  const old = oldFolder(userData)
  if (!old || (await exists(join(userData, DONE)))) return null
  const ourData = async (): Promise<boolean> => (await names(join(old, 'data'), DATA_FILE)).length > 0
  try {
    const text = await whileInUse(() => readFile(join(old, 'settings.json'), 'utf8'))
    return isOurSettings(text) || (await ourData()) ? text : null
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT' || !(await ourData())) return null
    throw new OldSettingsInUse('the settings of the earlier version are in use by another program', { cause: e })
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
 * Missing files of a folder. They can all be downloaded again, so one that cannot be copied is left out; false
 * when the disk is full. Files are only ever replaced whole, never changed, so images can be hard links: no time
 * and no space, and deleting either folder leaves the other as it is.
 */
async function bringFolder(from: string, to: string, pattern: RegExp, linked: boolean): Promise<boolean> {
  const there = new Set(await names(to, pattern))
  const missing = (await names(from, pattern)).filter((n) => !there.has(n))
  if (missing.length > 0) await mkdir(to, { recursive: true })
  for (const name of missing) {
    const [source, target] = [join(from, name), join(to, name)]
    try {
      if (linked && (await link(source, target).then(() => true, () => false))) continue
      await write(target, (tmp) => copyFile(source, tmp, constants.COPYFILE_EXCL))
    } catch (e) {
      console.error(`${name} not copied from the earlier version`, e)
      if ((e as NodeJS.ErrnoException).code === 'ENOSPC') return false
    }
  }
  return true
}

async function bring(userData: string, old: string): Promise<void> {
  if (await exists(join(userData, DONE))) return
  const settings = await readOldSettings(userData).catch((e: unknown) => e as Error)
  // no settings at all: only the names in the data folder can tell
  if (settings === null && (await names(join(old, 'data'), DATA_FILE)).length === 0) return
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
  complete = (await bringFolder(join(old, 'data'), join(userData, 'data'), DATA_FILE, false)) && complete
  complete = (await bringFolder(join(old, 'images'), join(userData, 'images'), IMAGE_FILE, true)) && complete
  // otherwise the next start goes on from here
  if (complete) await writeFile(join(userData, DONE), 'Settings, data and images were copied from the folder "app".\n')
}

/**
 * Copies what the app had saved under its old name, once; the old folder is never changed. Never fails and never
 * waits long: until the settings are copied, loadSettings and updateSettings read the old ones.
 */
export async function bringOldData(userData: string): Promise<void> {
  const old = oldFolder(userData)
  if (!old) return
  let timer: NodeJS.Timeout | undefined
  await Promise.race([
    bring(userData, old).catch((e) => console.error('data of the earlier version not copied', e)),
    new Promise<void>((done) => (timer = setTimeout(done, LIMIT)))
  ])
  clearTimeout(timer)
}
