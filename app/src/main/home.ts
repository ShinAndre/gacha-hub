import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join } from 'node:path'
import type { App } from 'electron'
import { setOldFolders } from './user-data'

/**
 * Written by `npm run install:local` in the program folder. It says that the data is in `user-data` beside that
 * folder, and where to look for the data saved before.
 */
export const INSTALLED = 'installed.json'

/** The installed layout, `app` and `user-data` side by side; null when the program is anywhere else. */
export function installedData(exe: string): { dir: string; oldFolders: string[] } | null {
  let text: string
  try {
    text = readFileSync(join(dirname(exe), INSTALLED), 'utf8')
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null
    text = ''
  }
  let oldFolders: string[] = []
  try {
    const { oldData } = JSON.parse(text) as { oldData?: unknown }
    // the newest first
    if (typeof oldData === 'string' && isAbsolute(oldData))
      oldFolders = [join(oldData, 'gacha-hub'), join(oldData, 'app')]
  } catch {
    // the mark itself is what counts
  }
  return { dir: join(dirname(dirname(exe)), 'user-data'), oldFolders }
}

const WHAT_TO_DO =
  'Your settings are safe, and Gacha Hub did not start so as not to begin again without them.\n\n' +
  'Check that the disk is connected and not write-protected, and that the folders "app" and "user-data" are still ' +
  'side by side. Then start Gacha Hub again.'

/**
 * Keeps everything in the installed layout, before anything reads or writes the data folder. Returns what to tell
 * the user when the folder cannot be used: starting with another one would look like losing everything.
 */
export function keepDataBeside(
  app: Pick<App, 'isPackaged' | 'commandLine' | 'getPath' | 'setPath' | 'setAppLogsPath'>
): string | null {
  if (!app.isPackaged || app.commandLine.hasSwitch('user-data-dir')) return null
  const installed = installedData(app.getPath('exe'))
  if (!installed) return null
  const { dir, oldFolders } = installed
  if (!statSync(dir, { throwIfNoEntry: false }))
    return `The data folder is missing:\n${dir}\n\n${WHAT_TO_DO}`
  try {
    const probe = join(dir, `write-test-${process.pid}`)
    writeFileSync(probe, 'x')
    rmSync(probe, { force: true })
    mkdirSync(join(dir, 'Crashpad'), { recursive: true })
  } catch (e) {
    return `Gacha Hub cannot write in its data folder:\n${dir}\n(${(e as NodeJS.ErrnoException).code ?? String(e)})\n\n${WHAT_TO_DO}`
  }
  app.setPath('userData', dir)
  app.setPath('sessionData', dir)
  app.setPath('crashDumps', join(dir, 'Crashpad'))
  app.setAppLogsPath(join(dir, 'logs'))
  setOldFolders(dir, oldFolders)
  return null
}
