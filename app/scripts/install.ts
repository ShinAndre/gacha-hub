import { execFile } from 'node:child_process'
import {
  cp,
  mkdir,
  readdir,
  realpath,
  rename as realRename,
  rm,
  stat,
  writeFile
} from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { INSTALLED } from '../src/main/home'

const run = promisify(execFile)
export const EXE = 'Gacha Hub.exe'

/** Values go in as environment variables: no quoting to get wrong. */
async function powershell(script: string, env: Record<string, string>): Promise<string> {
  const { stdout } = await run(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      `$ErrorActionPreference='Stop';[Console]::OutputEncoding=[Text.Encoding]::UTF8;${script}`
    ],
    { env: { ...process.env, ...env }, windowsHide: true }
  )
  return stdout.trim()
}

/** Some program that is running was started from this folder. */
export async function isRunning(dir: string): Promise<boolean> {
  const count = await powershell(
    '@(Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -and ' +
      '$_.ExecutablePath.StartsWith($env:GH_DIR, [StringComparison]::OrdinalIgnoreCase) }).Count',
    { GH_DIR: resolve(dir) + '\\' }
  )
  if (!/^\d+$/.test(count)) throw new Error('Windows did not say which programs are running')
  return count !== '0'
}

// Windows knows where the desktop is, also when OneDrive has moved it
const SHORTCUT =
  "$d=if($env:GH_FOLDER){$env:GH_FOLDER}else{[Environment]::GetFolderPath('Desktop')};" +
  "if(-not $d){throw 'no desktop folder'};$p=Join-Path $d 'Gacha Hub.lnk';"

const NOTHING_CHANGED = 'Nothing was changed.'

const samePath = async (a: string, b: string): Promise<boolean> => {
  const [x, y] = await Promise.all([a, b].map((p) => realpath(p).catch(() => resolve(p))))
  return x.toLowerCase() === y.toLowerCase()
}

/**
 * Where the shortcut that is there leads: 'lost' is a Gacha Hub that is not in its place any more. Throws when the
 * shortcut must not be changed.
 */
async function lookAtShortcut(exe: string, folder: string): Promise<'none' | 'ours' | 'lost'> {
  const found = await powershell(
    `${SHORTCUT}if(Test-Path -LiteralPath $p){'at '+(New-Object -ComObject WScript.Shell).CreateShortcut($p).TargetPath}`,
    { GH_FOLDER: folder }
  )
  if (!found) return 'none'
  const path = found.slice(3)
  if (path && (await samePath(path, exe))) return (await exists(path)) ? 'ours' : 'lost'
  const dir = path && dirname(path)
  if (path && basename(path).toLowerCase() === EXE.toLowerCase()) {
    if (await marked(dir))
      throw new Error(
        `The shortcut "Gacha Hub" starts the one installed in ${dirname(dir)}.\n` +
          `To update that one: npm run install:local -- --target="${dirname(dir)}"\n` +
          `To install another one, rename or delete the shortcut first. ${NOTHING_CHANGED}`
      )
    if (basename(dir).toLowerCase() === 'app' && !(await exists(path))) return 'lost'
  }
  throw new Error(
    `There is already a shortcut "Gacha Hub" to another program${path && ` (${path})`}. ` +
      `Rename or delete it, then install again. ${NOTHING_CHANGED}`
  )
}

/** Creates or updates the shortcut, on the desktop unless a folder is given; returns its path. */
export async function createShortcut(exe: string, folder = ''): Promise<string> {
  await lookAtShortcut(exe, folder)
  return powershell(
    SHORTCUT +
      '$s=(New-Object -ComObject WScript.Shell).CreateShortcut($p);$s.TargetPath=$env:GH_EXE;' +
      "$s.Arguments='';$s.WorkingDirectory=$env:GH_WORK;$s.IconLocation=$env:GH_EXE+',0';" +
      "$s.Description='Tier lists, characters and music of seven gacha games';$s.Save();$p",
    { GH_EXE: resolve(exe), GH_WORK: dirname(resolve(exe)), GH_FOLDER: folder }
  )
}

const exists = (path: string): Promise<boolean> =>
  stat(path).then(
    () => true,
    (e: NodeJS.ErrnoException) => {
      if (e.code === 'ENOENT') return false
      throw e
    }
  )

/** Made by install(): only such a folder may be replaced or deleted. */
const marked = (dir: string): Promise<boolean> => exists(join(dir, INSTALLED))

/** The mark goes last, so that what a deletion leaves behind is still known as ours. */
async function removeOurs(dir: string): Promise<void> {
  if (!(await exists(dir))) return
  for (const name of await readdir(dir))
    if (name !== INSTALLED) await rm(join(dir, name), { recursive: true, force: true })
  await rm(dir, { recursive: true, force: true })
}

/** The antivirus holds new files for a moment. */
async function patiently(task: () => Promise<void>): Promise<void> {
  for (let i = 1; ; i++) {
    try {
      return await task()
    } catch (e) {
      if (
        i === 8 ||
        !['EPERM', 'EACCES', 'EBUSY'].includes((e as NodeJS.ErrnoException).code ?? '')
      )
        throw e
      await new Promise((done) => setTimeout(done, 100 * i))
    }
  }
}

export interface InstallOptions {
  /** the folder just built */
  from: string
  /** gets `app`, replaced each time, and `user-data`, never touched once it is there */
  target: string
  /** where Windows keeps the data of programs: the first start copies what earlier versions saved there */
  oldData: string
  isRunning?: (dir: string) => Promise<boolean>
  rename?: (from: string, to: string) => Promise<void>
  copy?: (from: string, to: string) => Promise<void>
}

/** `given` is the --target= of the command line; without it, "Gacha Hub" in the folder of the project. */
export async function chooseTarget(root: string, given?: string): Promise<string> {
  if (given !== undefined) {
    if (!isAbsolute(given))
      throw new Error(`--target= needs a whole path, such as --target="D:\\Gacha Hub"`)
    return resolve(given)
  }
  const git = await stat(join(root, '.git')).catch(() => null)
  if (git?.isFile())
    throw new Error(
      `${root} is a git worktree: the program and its data would be deleted together with it.\n` +
        'Install from the main folder of the project, or say where with -- --target="..."'
    )
  return join(root, 'Gacha Hub')
}

/** Throws when what is in this folder forbids an installation. Changes nothing. */
async function checkFolders(target: string): Promise<void> {
  const [app, fresh, old] = ['app', 'app.new', 'app.old'].map((n) => join(target, n))
  for (const dir of [app, old, fresh])
    if ((await exists(dir)) && !(await marked(dir))) {
      // interrupted between making the folder and marking it
      if (dir === fresh && (await readdir(dir)).length === 0) continue
      throw new Error(
        `${dir} was not made by this installation (it has no ${INSTALLED}): is the target right? ${NOTHING_CHANGED}`
      )
    }
  const data = join(target, 'user-data')
  if (((await exists(app)) || (await exists(old))) && !(await exists(data)))
    throw new Error(
      `The data folder is missing: ${data}\nPut it back beside "app", then install again. To begin again ` +
        `without the saved data, make an empty folder with that name. ${NOTHING_CHANGED}`
    )
}

async function refuseWhileRunning(target: string, running = isRunning): Promise<void> {
  if (await running(join(target, 'app')))
    throw new Error(`Close Gacha Hub first, then install again. ${NOTHING_CHANGED}`)
}

export interface CheckOptions {
  target: string
  /** the target was given by hand */
  given: boolean
  shortcutFolder?: string
  isRunning?: (dir: string) => Promise<boolean>
}

/** Before the build, which takes a while: all the reasons not to install. */
export async function checkInstall({
  target,
  given,
  shortcutFolder,
  isRunning: running
}: CheckOptions): Promise<void> {
  await checkFolders(target)
  await refuseWhileRunning(target, running)
  const shortcut = await lookAtShortcut(join(target, 'app', EXE), shortcutFolder ?? '')
  if (shortcut !== 'lost' || given) return
  for (const name of ['app', 'app.old', 'user-data'])
    if (await exists(join(target, name))) return
  throw new Error(
    'The shortcut "Gacha Hub" leads to a program that is not there any more. If its folder was moved, say where it ' +
      'is now: npm run install:local -- --target="..."\n' +
      `To install a new one in ${target}, delete the shortcut first. ${NOTHING_CHANGED}`
  )
}

export async function install({
  from,
  target,
  oldData,
  isRunning: running,
  rename = realRename,
  copy = (a, b) => cp(a, b, { recursive: true })
}: InstallOptions): Promise<void> {
  const [app, fresh, old] = ['app', 'app.new', 'app.old'].map((n) => join(target, n))
  await checkFolders(target)
  // an update was interrupted between its two steps
  if (!(await exists(app)) && (await exists(old))) await patiently(() => rename(old, app))
  await refuseWhileRunning(target, running)
  if (!(await exists(join(from, EXE))))
    throw new Error(`${join(from, EXE)} is missing: the build did not end well`)

  await removeOurs(fresh)
  await mkdir(fresh, { recursive: true })
  await writeFile(join(fresh, INSTALLED), JSON.stringify({ oldData }, null, 2))
  await copy(from, fresh)

  await removeOurs(old)
  // it may have been started, or the folders changed, during the copy
  await checkFolders(target)
  await refuseWhileRunning(target, running)
  const update = await exists(app)
  if (!update) await mkdir(join(target, 'user-data'), { recursive: true })
  // Windows refuses while a file inside is in use
  if (update) await patiently(() => rename(app, old))
  try {
    await patiently(() => rename(fresh, app))
  } catch (e) {
    if (update) await patiently(() => rename(old, app))
    throw e
  }
  await removeOurs(old).catch(() =>
    console.warn(`${old} could not be deleted; the next update tries again`)
  )
}
