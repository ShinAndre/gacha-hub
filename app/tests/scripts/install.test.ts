import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { copyFile, mkdir, mkdtemp, open, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  checkInstall,
  chooseTarget,
  createShortcut,
  install,
  isRunning
} from '../../scripts/install'
import { installedData } from '../../src/main/home'

let base: string
let from: string
let target: string
beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), 'gh-install-'))
  from = join(base, 'built')
  target = join(base, 'Gacha Hub')
  await build('new')
})
afterEach(() => rm(base, { recursive: true, force: true, maxRetries: 5 }))

const build = async (version: string): Promise<void> => {
  await mkdir(join(from, 'resources'), { recursive: true })
  await writeFile(join(from, 'Gacha Hub.exe'), version)
  await writeFile(join(from, 'resources/app.asar'), version)
}
const go = (running = false): Promise<void> =>
  install({ from, target, oldData: 'C:\\Roaming', isRunning: () => Promise.resolve(running) })
const version = (): Promise<string> => readFile(join(target, 'app/resources/app.asar'), 'utf8')

describe('install:local', () => {
  it('makes the layout the program looks for', async () => {
    await go()
    expect((await readdir(target)).sort()).toEqual(['app', 'user-data'])
    expect(installedData(join(target, 'app/Gacha Hub.exe'))).toEqual({
      dir: join(target, 'user-data'),
      oldFolders: ['C:\\Roaming\\gacha-hub', 'C:\\Roaming\\app']
    })
  })

  it('an update replaces the program, files that are gone included, and leaves the data alone', async () => {
    await go()
    await writeFile(join(target, 'user-data/settings.json'), 'mine')
    await writeFile(join(target, 'app/gone.dll'), '')
    await build('newer')
    await go()
    expect(await version()).toBe('newer')
    expect(existsSync(join(target, 'app/gone.dll'))).toBe(false)
    expect(await readFile(join(target, 'user-data/settings.json'), 'utf8')).toBe('mine')
    expect((await readdir(target)).sort()).toEqual(['app', 'user-data'])
  })

  it('changes nothing while the program is running', async () => {
    await go()
    await build('newer')
    await expect(go(true)).rejects.toThrow(/Close Gacha Hub/)
    expect(await version()).toBe('new')
    expect((await readdir(target)).sort()).toEqual(['app', 'user-data'])
  })

  it('a build without its program is refused', async () => {
    await go()
    await rm(join(from, 'Gacha Hub.exe'))
    await expect(go()).rejects.toThrow(/Gacha Hub\.exe/)
    expect(await version()).toBe('new')
  })

  it.runIf(process.platform === 'win32')(
    'a file in use: the old program stays, whole',
    async () => {
      await go()
      await build('newer')
      const used = await open(join(target, 'app/resources/app.asar'))
      try {
        await expect(go()).rejects.toThrow()
      } finally {
        await used.close()
      }
      expect(await version()).toBe('new')
      expect(existsSync(join(target, 'app/Gacha Hub.exe'))).toBe(true)
    },
    20_000
  )

  it('the old program comes back when the new one cannot take its place', async () => {
    await go()
    await build('newer')
    const rename = vi.fn(async (a: string, b: string) => {
      if (a.endsWith('app.new')) throw Object.assign(new Error('no'), { code: 'EIO' })
      const { rename: real } = await import('node:fs/promises')
      await real(a, b)
    })
    await expect(
      install({ from, target, oldData: '', isRunning: async () => false, rename })
    ).rejects.toThrow('no')
    expect(await version()).toBe('new')
    await go()
    expect(await version()).toBe('newer')
    expect((await readdir(target)).sort()).toEqual(['app', 'user-data'])
  })

  it('an update interrupted between the two steps loses nothing', async () => {
    await go()
    const { rename } = await import('node:fs/promises')
    await rename(join(target, 'app'), join(target, 'app.old'))
    await expect(go(true)).rejects.toThrow()
    expect(await version()).toBe('new')
  })

  it.each(['app', 'app.old', 'app.new'])(
    'a folder "%s" that it did not make is never touched',
    async (name) => {
      await mkdir(join(target, name, 'src'), { recursive: true })
      await writeFile(join(target, name, 'src/index.ts'), 'precious')
      await expect(go()).rejects.toThrow(join(target, name))
      expect(await readdir(target)).toEqual([name])
      expect(await readFile(join(target, name, 'src/index.ts'), 'utf8')).toBe('precious')
    }
  )

  it('a copy that was interrupted at any moment is made again', async () => {
    // the folder was made, the mark not yet
    await mkdir(join(target, 'app.new'), { recursive: true })
    await go()
    await rm(join(from, 'resources/app.asar'))
    await mkdir(join(from, 'resources/app.asar'))
    const cut = vi.fn().mockRejectedValue(Object.assign(new Error('full'), { code: 'ENOSPC' }))
    await expect(
      install({ from, target, oldData: '', isRunning: async () => false, copy: cut })
    ).rejects.toThrow('full')
    expect(await readdir(join(target, 'app.new'))).toEqual(['installed.json'])
    await rm(join(from, 'resources/app.asar'), { recursive: true })
    await build('newer')
    await go()
    expect(await version()).toBe('newer')
    expect((await readdir(target)).sort()).toEqual(['app', 'user-data'])
  })

  it.runIf(process.platform === 'win32')(
    'an old program that cannot be deleted whole keeps its mark, and goes at the next update',
    async () => {
      await go()
      await build('newer')
      vi.spyOn(console, 'warn').mockImplementation(() => {})
      let used: Awaited<ReturnType<typeof open>> | undefined
      const { rename: real } = await import('node:fs/promises')
      const rename = async (a: string, b: string): Promise<void> => {
        await real(a, b)
        // 0x10000000: nobody else can open or delete it
        if (a.endsWith('app.new'))
          used = await open(join(target, 'app.old/Gacha Hub.exe'), 0x10000000)
      }
      await install({ from, target, oldData: '', isRunning: async () => false, rename })
      expect(await readdir(join(target, 'app.old'))).toContain('installed.json')
      await used?.close()
      await go()
      expect((await readdir(target)).sort()).toEqual(['app', 'user-data'])
      vi.restoreAllMocks()
    },
    20_000
  )

  it('the data folder is made by the first installation only: an update without it stops', async () => {
    await go()
    await rm(join(target, 'user-data'), { recursive: true })
    await build('newer')
    await expect(go()).rejects.toThrow(join(target, 'user-data'))
    expect(await version()).toBe('new')
    expect(await readdir(target)).toEqual(['app'])
  })

  it('at the first installation the data folder is there before the program', async () => {
    const seen: string[][] = []
    const { rename: real } = await import('node:fs/promises')
    const rename = async (a: string, b: string): Promise<void> => {
      seen.push((await readdir(target)).sort())
      await real(a, b)
    }
    await install({ from, target, oldData: '', isRunning: async () => false, rename })
    expect(seen).toEqual([['app.new', 'user-data']])
  })
})

describe('where to install', () => {
  it('beside the folders of the project, or where it is told', async () => {
    await mkdir(join(base, '.git'))
    expect(await chooseTarget(base)).toBe(join(base, 'Gacha Hub'))
    expect(await chooseTarget(base, join(base, 'x'))).toBe(join(base, 'x'))
  })
  it.each(['', ' ', 'Gacha Hub', 'E:'])('--target=%s is refused', async (given) => {
    await expect(chooseTarget(base, given)).rejects.toThrow(/--target/)
  })
  it('not in a git worktree, which is deleted later, unless told', async () => {
    await writeFile(join(base, '.git'), 'gitdir: C:/x')
    await expect(chooseTarget(base)).rejects.toThrow(/worktree/)
    expect(await chooseTarget(base, target)).toBe(target)
  })
})

describe.runIf(process.platform === 'win32')('Windows', () => {
  it('knows a program that runs from a folder, and only that one', async () => {
    const dir = join(base, "it's [here]")
    await mkdir(dir)
    await copyFile(process.execPath, join(dir, 'busy.exe'))
    const { spawn } = await import('node:child_process')
    const p = spawn(join(dir, 'busy.exe'), ['-e', 'setTimeout(() => {}, 25000)'])
    const gone = new Promise((r) => p.on('close', r))
    try {
      expect(await isRunning(dir)).toBe(true)
      expect(await isRunning(join(base, "it's"))).toBe(false)
    } finally {
      p.kill()
      await gone
    }
    expect(await isRunning(dir)).toBe(false)
  }, 30_000)

  /** Makes or reads the shortcut without the code under test. */
  const shortcut = (script: string, env: Record<string, string> = {}): string[] =>
    execFileSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        '[Console]::OutputEncoding=[Text.Encoding]::UTF8;' +
          `$s=(New-Object -ComObject WScript.Shell).CreateShortcut($env:LNK);${script}`
      ],
      { encoding: 'utf8', env: { ...process.env, LNK: join(base, 'Gacha Hub.lnk'), ...env } }
    )
      .trim()
      .split(/\r?\n/)
  const pointTo = (exe: string): string[] =>
    shortcut('$s.TargetPath=$env:EXE;$s.Arguments="--old";$s.Save()', { EXE: exe })
  const exeIn = (dir: string): string => join(dir, 'app', 'Gacha Hub.exe')
  const check = (given = false): Promise<void> =>
    checkInstall({ target, given, shortcutFolder: base, isRunning: async () => false })

  it('makes the shortcut, and again over the old one, without its arguments', async () => {
    await go()
    expect(await createShortcut(exeIn(target), base)).toBe(join(base, 'Gacha Hub.lnk'))
    pointTo(exeIn(target))
    await check()
    await createShortcut(exeIn(target), base)
    const [path, dir, icon, args] = shortcut(
      '$s.TargetPath;$s.WorkingDirectory;$s.IconLocation;"[$($s.Arguments)]"'
    )
    expect(path.toLowerCase()).toContain('gacha hub.exe')
    expect(dir).toMatch(/Gacha Hub\\app$/)
    expect(icon).toMatch(/Gacha Hub\.exe,0$/)
    expect(args).toBe('[]')
  }, 30_000)

  it('a shortcut of the same name to another program is left alone', async () => {
    pointTo(process.execPath)
    await expect(check(true)).rejects.toThrow(/another program/)
    await expect(createShortcut(exeIn(target), base)).rejects.toThrow(/another program/)
    expect(shortcut('$s.TargetPath;$s.Arguments')[1]).toBe('--old')
  }, 30_000)

  it('a shortcut to another installed one stops it and names that folder', async () => {
    const moved = join(base, 'moved')
    await install({ from, target: moved, oldData: '', isRunning: async () => false })
    pointTo(exeIn(moved))
    await expect(check()).rejects.toThrow(`--target="${moved}"`)
    expect(existsSync(target)).toBe(false)
  }, 30_000)

  it('after a move the shortcut leads nowhere: no second copy, unless the place is given', async () => {
    pointTo(exeIn(target))
    await expect(check()).rejects.toThrow(/moved/)
    await check(true)
    pointTo(exeIn(join(base, 'before')))
    await expect(check()).rejects.toThrow(/moved/)
    // the whole project was moved, with the program in it
    await go()
    await check()
    await createShortcut(exeIn(target), base)
  }, 30_000)
})
