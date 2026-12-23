import { mkdir, mkdtemp, open, readFile, readdir, rm, stat, writeFile, type FileHandle } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { firstTheme } from '../../src/main/first-theme'
import { DEFAULT_SETTINGS, loadSettings, updateSettings, waitingForOldSettings } from '../../src/main/settings'
import { bringOldData } from '../../src/main/user-data'

let base: string
let user: string
let old: string
const locks: FileHandle[] = []
const image = `${'a'.repeat(40)}.webp`
const settings = { ...DEFAULT_SETTINGS, theme: 'jade', owned: { hsr: ['1005', '1006'] } }

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), 'gh-user-'))
  user = join(base, 'gacha-hub')
  old = join(base, 'app')
  // Chromium makes the new folder before any of our code runs
  await mkdir(user)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(async () => {
  vi.restoreAllMocks()
  await Promise.all(locks.splice(0).map((l) => l.close()))
  await rm(base, { recursive: true, force: true })
})

const put = async (file: string, text: string): Promise<void> => {
  await mkdir(dirname(join(base, file)), { recursive: true })
  await writeFile(join(base, file), text)
}
const has = (file: string): Promise<boolean> =>
  stat(join(base, file)).then(
    () => true,
    () => false
  )
const oldApp = async (): Promise<void> => {
  await put('app/settings.json', JSON.stringify(settings))
  await put('app/data/hsr.characters.json', '{"old":1}')
  await put(`app/images/${image}`, 'picture')
  await put('app/Local Storage/x', 'chromium')
  await put('app/data/other.json', 'not ours')
  await put('app/images/me.png', 'not ours')
}
/** Opened so that nobody else can read it, as some antivirus programs do. */
const lock = async (file: string): Promise<void> => {
  const O_EXLOCK = 0x10000000
  locks.push(await open(join(base, file), 0x0 | O_EXLOCK))
}
const list = async (dir: string): Promise<string[]> => (await readdir(dir, { recursive: true })).sort()

describe('data of the folder used before, "app"', () => {
  it('is copied: settings, data and images, only ours, and the old folder stays as it was', async () => {
    await oldApp()
    const before = await list(old)
    await bringOldData(user)
    expect(await loadSettings(join(user, 'settings.json'))).toEqual(settings)
    expect(await readFile(join(user, 'data/hsr.characters.json'), 'utf8')).toBe('{"old":1}')
    expect(await readFile(join(user, 'images', image), 'utf8')).toBe('picture')
    expect((await list(user)).filter((f) => /other|me\.png|Local|tmp/.test(f))).toEqual([])
    expect(await list(old)).toEqual(before)
    expect(await readFile(join(old, 'settings.json'), 'utf8')).toBe(JSON.stringify(settings))
  })

  it('is copied once: what is deleted later does not come back', async () => {
    await oldApp()
    await bringOldData(user)
    await rm(join(user, 'data'), { recursive: true })
    await rm(join(user, 'settings.json'))
    await bringOldData(user)
    expect(await has('gacha-hub/data/hsr.characters.json')).toBe(false)
    expect(await loadSettings(join(user, 'settings.json'))).toEqual(DEFAULT_SETTINGS)
  })

  it('goes on after an interruption and never replaces what is already there', async () => {
    await oldApp()
    await put('gacha-hub/settings.json', JSON.stringify({ ...settings, theme: 'ruby' }))
    await put('gacha-hub/data/hsr.characters.json', '{"new":1}')
    await bringOldData(user)
    expect((await loadSettings(join(user, 'settings.json'))).theme).toBe('ruby')
    expect(await readFile(join(user, 'data/hsr.characters.json'), 'utf8')).toBe('{"new":1}')
    expect(await has(`gacha-hub/images/${image}`)).toBe(true)
  })

  it('stays where it is when the folder is of another program', async () => {
    await put('app/settings.json', JSON.stringify({ theme: 'dark', window: { width: 5 } }))
    await put('app/data/users.json', '{}')
    await bringOldData(user)
    expect(await list(user)).toEqual([])
    expect(await loadSettings(join(user, 'settings.json'))).toEqual(DEFAULT_SETTINGS)
  })

  it('is looked for only beside the folder of Gacha Hub', async () => {
    await oldApp()
    await bringOldData(join(base, 'elsewhere'))
    expect(await has('elsewhere')).toBe(false)
  })

  it('is copied also with damaged settings, which are then recovered as always', async () => {
    await oldApp()
    await put('app/settings.json', '{"theme":')
    await bringOldData(user)
    expect(await readFile(join(user, 'settings.json'), 'utf8')).toBe('{"theme":')
  })

  it.runIf(process.platform === 'win32')('settings in use: the app starts, saves nothing over them and gets them later', async () => {
    await oldApp()
    await lock('app/settings.json')
    await bringOldData(user)
    const file = join(user, 'settings.json')
    expect(await loadSettings(file)).toEqual(DEFAULT_SETTINGS)
    expect(await waitingForOldSettings(file)).toBe(true)
    await expect(updateSettings(file, { theme: 'ruby' })).rejects.toThrow()
    expect(await has('gacha-hub/settings.json')).toBe(false)
    expect(await has('gacha-hub/data/hsr.characters.json')).toBe(true)
    await locks.pop()!.close()
    expect(await waitingForOldSettings(file)).toBe(false)
    expect(await loadSettings(file)).toEqual(settings)
    const saved = await updateSettings(file, { theme: 'ruby' })
    expect(saved).toEqual({ ...settings, theme: 'ruby' })
    expect(await loadSettings(file)).toEqual(saved)
  }, 20_000)

  it.runIf(process.platform === 'win32')('a data file in use is left out and the rest arrives', async () => {
    await oldApp()
    await lock('app/data/hsr.characters.json')
    await bringOldData(user)
    expect((await loadSettings(join(user, 'settings.json'))).theme).toBe('jade')
    expect(await has(`gacha-hub/images/${image}`)).toBe(true)
  })

  it('settings that cannot be written yet are read from the old folder', async () => {
    await oldApp()
    await rm(user, { recursive: true })
    await writeFile(user, 'in the way')
    await bringOldData(user)
    expect(await loadSettings(join(user, 'settings.json'))).toEqual(settings)
  })

  it('gives its theme to the first window', async () => {
    await oldApp()
    expect(firstTheme(join(user, 'settings.json'))).toBe('jade')
  })
})
