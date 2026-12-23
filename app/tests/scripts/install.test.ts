import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { copyFile, mkdir, mkdtemp, open, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createShortcut, install, isRunning } from '../../scripts/install'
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
afterEach(() => rm(base, { recursive: true, force: true }))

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

  it('makes the shortcut, and again over the old one', async () => {
    const exe = join(target, 'app', 'Gacha Hub.exe')
    await go()
    for (let i = 0; i < 2; i++)
      expect(await createShortcut(exe, base)).toBe(join(base, 'Gacha Hub.lnk'))
    const read =
      '[Console]::OutputEncoding=[Text.Encoding]::UTF8;$s=(New-Object -ComObject WScript.Shell).CreateShortcut($env:LNK);' +
      '$s.TargetPath;$s.WorkingDirectory;$s.IconLocation'
    const out = execFileSync('powershell.exe', ['-NoProfile', '-Command', read], {
      encoding: 'utf8',
      env: { ...process.env, LNK: join(base, 'Gacha Hub.lnk') }
    })
    const [path, dir, icon] = out.trim().split(/\r?\n/)
    expect(path.toLowerCase()).toContain('gacha hub.exe')
    expect(dir).toMatch(/Gacha Hub\\app$/)
    expect(icon).toMatch(/Gacha Hub\.exe,0$/)
  }, 30_000)
})
