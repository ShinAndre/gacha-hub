import { execFile } from 'node:child_process'
import { cp, mkdir, rename as realRename, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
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

/** Creates or updates the shortcut, on the desktop unless a folder is given; returns its path. */
export function createShortcut(exe: string, folder = ''): Promise<string> {
  return powershell(
    // Windows knows where the desktop is, also when OneDrive has moved it
    "$d=if($env:GH_FOLDER){$env:GH_FOLDER}else{[Environment]::GetFolderPath('Desktop')};" +
      "if(-not $d){throw 'no desktop folder'};$p=Join-Path $d 'Gacha Hub.lnk';" +
      '$s=(New-Object -ComObject WScript.Shell).CreateShortcut($p);$s.TargetPath=$env:GH_EXE;' +
      "$s.WorkingDirectory=$env:GH_WORK;$s.IconLocation=$env:GH_EXE+',0';" +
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
}

export async function refuseWhileRunning(target: string, running = isRunning): Promise<void> {
  if (await running(join(target, 'app')))
    throw new Error('Close Gacha Hub first, then install again. Nothing was changed.')
}

export async function install({
  from,
  target,
  oldData,
  isRunning: running,
  rename = realRename
}: InstallOptions): Promise<void> {
  const [app, fresh, old] = ['app', 'app.new', 'app.old'].map((n) => join(target, n))
  // an update was interrupted between its two steps
  if (!(await exists(app)) && (await exists(old))) await patiently(() => rename(old, app))
  await refuseWhileRunning(target, running)
  if (!(await exists(join(from, EXE))))
    throw new Error(`${join(from, EXE)} is missing: the build did not end well`)

  await rm(fresh, { recursive: true, force: true })
  await mkdir(target, { recursive: true })
  await cp(from, fresh, { recursive: true, errorOnExist: true, force: false })
  await writeFile(join(fresh, INSTALLED), JSON.stringify({ oldData }, null, 2))

  await rm(old, { recursive: true, force: true })
  // it may have been started during the copy
  await refuseWhileRunning(target, running)
  const update = await exists(app)
  // Windows refuses while a file inside is in use
  if (update) await patiently(() => rename(app, old))
  try {
    await patiently(() => rename(fresh, app))
  } catch (e) {
    if (update) await patiently(() => rename(old, app))
    throw e
  }
  await mkdir(join(target, 'user-data'), { recursive: true })
  await rm(old, { recursive: true, force: true }).catch(() =>
    console.warn(`${old} could not be deleted; the next update tries again`)
  )
}
