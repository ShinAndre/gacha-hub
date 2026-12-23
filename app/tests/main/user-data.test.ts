import {
  mkdir,
  mkdtemp,
  open,
  readFile,
  readdir,
  rm,
  stat,
  writeFile,
  type FileHandle
} from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { dirname, join, parse } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { firstLook } from '../../src/main/first-look'
import {
  DEFAULT_SETTINGS,
  loadSettings,
  updateSettings,
  waitingForOldSettings
} from '../../src/main/settings'
import { resolveImage, toImgUrl } from '../../src/main/images'
import { createHandlers } from '../../src/main/ipc'
import { askToCloseOldApp } from '../../src/main/old-app'
import { bringOldData, oldAppOpen, setOldFolders, stopBringing } from '../../src/main/user-data'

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
  await rm(base, { recursive: true, force: true, maxRetries: 5 })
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
/** The pictures go on after bringOldData has ended. */
const bringAll = async (): Promise<void> => {
  await bringOldData(user)
  await vi.waitFor(() => stat(join(user, 'old-data-copied')), 10_000)
}
const list = async (dir: string): Promise<string[]> =>
  (await readdir(dir, { recursive: true })).sort()

describe('data of the folder used before, "app"', () => {
  it('is copied: settings, data and images, only ours, and the old folder stays as it was', async () => {
    await oldApp()
    const before = await list(old)
    await bringAll()
    expect(await loadSettings(join(user, 'settings.json'))).toEqual(settings)
    expect(await readFile(join(user, 'data/hsr.characters.json'), 'utf8')).toBe('{"old":1}')
    expect(await readFile(join(user, 'images', image), 'utf8')).toBe('picture')
    expect((await list(user)).filter((f) => /other|me\.png|Local|tmp/.test(f))).toEqual([])
    expect(await list(old)).toEqual(before)
    expect(await readFile(join(old, 'settings.json'), 'utf8')).toBe(JSON.stringify(settings))
  })

  it('is copied once: what is deleted later does not come back', async () => {
    await oldApp()
    await bringAll()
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
    await bringAll()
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

  it.runIf(process.platform === 'win32')(
    'settings in use: the app starts, saves nothing over them and gets them later',
    async () => {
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
    },
    20_000
  )

  it.runIf(process.platform === 'win32')(
    'a data file in use is left out and the rest arrives',
    async () => {
      await oldApp()
      await lock('app/data/hsr.characters.json')
      await bringAll()
      expect((await loadSettings(join(user, 'settings.json'))).theme).toBe('jade')
      expect(await has(`gacha-hub/images/${image}`)).toBe(true)
    }
  )

  it('settings that cannot be written yet are read from the old folder', async () => {
    await oldApp()
    await rm(user, { recursive: true })
    await writeFile(user, 'in the way')
    await bringOldData(user)
    expect(await loadSettings(join(user, 'settings.json'))).toEqual(settings)
  })

  it('gives its theme to the first window', async () => {
    await oldApp()
    expect(firstLook(join(user, 'settings.json')).theme).toBe('jade')
  })
})

const PNG = Buffer.from('\x89PNG\r\n\x1a\n picture', 'latin1')
const remote = (i: number): string => `https://x.test/${i}.png`
const nameOf = (i: number): string => new URL(toImgUrl(remote(i))).pathname.slice(1)

describe('data beside the program', () => {
  let beside: string
  beforeEach(async () => {
    beside = join(base, 'user-data')
    await mkdir(beside)
  })

  it('comes from the newest of the earlier folders, and from it alone', async () => {
    await oldApp()
    await put('gacha-hub/settings.json', JSON.stringify({ ...settings, theme: 'ruby' }))
    await put('gacha-hub/data/bd2.characters.json', '{"newest":1}')
    setOldFolders(beside, [user, old])
    expect(firstLook(join(beside, 'settings.json')).theme).toBe('ruby')
    await bringOldData(beside)
    expect((await loadSettings(join(beside, 'settings.json'))).theme).toBe('ruby')
    expect(await readdir(join(beside, 'data'))).toEqual(['bd2.characters.json'])
  })

  it('comes from the older one when the newest is not there', async () => {
    await oldApp()
    setOldFolders(beside, [user, old])
    expect(firstLook(join(beside, 'settings.json')).theme).toBe('jade')
    await bringOldData(beside)
    expect(await loadSettings(join(beside, 'settings.json'))).toEqual(settings)
  })

  it('a picture still to be copied is taken from the earlier folder, not from the network', async () => {
    await put('gacha-hub/settings.json', JSON.stringify(settings))
    await mkdir(join(user, 'images'))
    for (let i = 0; i < 300; i++) await writeFile(join(user, 'images', nameOf(i)), PNG)
    setOldFolders(beside, [user])
    await bringOldData(beside)
    const fetched = vi.fn()
    const images = join(beside, 'images')
    const all = Array.from({ length: 300 }, (_, i) =>
      resolveImage(images, remote(299 - i), fetched)
    )
    expect((await Promise.all(all)).every((r) => r.fromCache)).toBe(true)
    expect(fetched).not.toHaveBeenCalled()
    await vi.waitFor(async () => expect(await has('user-data/old-data-copied')).toBe(true), 10_000)
    expect((await readdir(images)).filter((n) => n.endsWith('.tmp'))).toEqual([])
  }, 30_000)

  it('a picture asked for just as the copy ends is not downloaded either', async () => {
    await put('gacha-hub/settings.json', JSON.stringify(settings))
    await mkdir(join(user, 'images'))
    await writeFile(join(user, 'images', nameOf(1)), PNG)
    setOldFolders(beside, [user])
    await bringOldData(beside)
    await vi.waitFor(() => stat(join(beside, 'old-data-copied')), 10_000)
    // as seen by a request that had looked before the file was there
    await rm(join(beside, 'images', nameOf(1)))
    const fetched = vi.fn()
    expect((await resolveImage(join(beside, 'images'), remote(1), fetched)).fromCache).toBe(true)
    expect(fetched).not.toHaveBeenCalled()
  })

  it('half copies of an interrupted start are removed, other files are not', async () => {
    await oldApp()
    const uuid = '01234567-89ab-cdef-0123-456789abcdef'
    await put(`user-data/images/${image}.${uuid}.tmp`, 'pic')
    await put(`user-data/data/hsr.tier.x.json.${uuid}.tmp`, '{')
    await put('user-data/images/mine.tmp', 'keep')
    setOldFolders(beside, [old])
    await bringOldData(beside)
    await vi.waitFor(async () => expect(await has('user-data/old-data-copied')).toBe(true), 10_000)
    expect((await list(beside)).filter((f) => f.endsWith('.tmp'))).toEqual([
      join('images', 'mine.tmp')
    ])
  })

  it('"Clear cache" during the copy stops it, and nothing comes back', async () => {
    await put('gacha-hub/settings.json', JSON.stringify(settings))
    await mkdir(join(user, 'images'))
    for (let i = 0; i < 300; i++) await writeFile(join(user, 'images', nameOf(i)), PNG)
    setOldFolders(beside, [user])
    await bringOldData(beside)
    const h = createHandlers(
      { userData: beside, getWindow: () => null, providers: [] },
      async () => {}
    )
    await h.clearCache()
    await new Promise((r) => setTimeout(r, 100))
    expect(await readdir(join(beside, 'images')).catch(() => [])).toEqual([])
    const fetched = vi.fn(async () => PNG)
    await resolveImage(join(beside, 'images'), remote(1), fetched)
    expect(fetched).toHaveBeenCalledOnce()
    await bringOldData(beside)
    await stopBringing(beside)
    expect(await readdir(join(beside, 'images'))).toEqual([nameOf(1)])
  })

  const clear = (): Promise<void> =>
    createHandlers(
      { userData: beside, getWindow: () => null, providers: [] },
      async () => {}
    ).clearCache()

  it('settings and data come from the same folder, also when the newest has no settings', async () => {
    await oldApp()
    await put('gacha-hub/data/bd2.characters.json', '{"newest":1}')
    await put('gacha-hub/old-data-copied', '')
    setOldFolders(beside, [user, old])
    await bringOldData(beside)
    expect(await loadSettings(join(beside, 'settings.json'))).toEqual(DEFAULT_SETTINGS)
    expect(await readdir(join(beside, 'data'))).toEqual(['bd2.characters.json'])
  })

  it('a folder that was still copying its settings gives the ones it was copying', async () => {
    await oldApp()
    await put('gacha-hub/data/bd2.characters.json', '{"newest":1}')
    setOldFolders(beside, [user, old])
    await bringOldData(beside)
    expect(await loadSettings(join(beside, 'settings.json'))).toEqual(settings)
    expect(await readdir(join(beside, 'data'))).toEqual(['bd2.characters.json'])
  })

  it('after "Clear cache" with settings in use, only they are copied later', async () => {
    await oldApp()
    await lock('app/settings.json')
    setOldFolders(beside, [old])
    await bringOldData(beside)
    await clear()
    await Promise.all(locks.splice(0).map((l) => l.close()))
    await bringOldData(beside)
    await vi.waitFor(() => stat(join(beside, 'old-data-copied')), 10_000)
    expect(await loadSettings(join(beside, 'settings.json'))).toEqual(settings)
    expect((await list(beside)).filter((f) => /characters|webp/.test(f))).toEqual([])
  }, 20_000)

  it('"Clear cache" before the copy has begun, or as it begins, is respected', async () => {
    await oldApp()
    setOldFolders(beside, [old])
    await clear()
    await bringOldData(beside)
    await vi.waitFor(() => stat(join(beside, 'old-data-copied')), 10_000)
    expect(await loadSettings(join(beside, 'settings.json'))).toEqual(settings)
    expect((await list(beside)).filter((f) => /characters|webp/.test(f))).toEqual([])
    const other = join(base, 'other')
    await mkdir(other)
    setOldFolders(other, [old])
    const copying = bringOldData(other)
    await stopBringing(other)
    await Promise.all(
      ['data', 'images'].map((d) =>
        rm(join(other, d), { recursive: true, force: true, maxRetries: 5 })
      )
    )
    await copying
    await new Promise((r) => setTimeout(r, 100))
    expect((await list(other)).filter((f) => /characters|webp/.test(f))).toEqual([])
  })

  it('"Clear cache" leaves no note where there is nothing to copy', async () => {
    await clear()
    expect(await readdir(beside)).toEqual([])
  })

  it.runIf(process.platform === 'win32')(
    'the earlier version still open is noticed, until its settings are copied',
    async () => {
      await oldApp()
      setOldFolders(beside, [user, old])
      expect(await oldAppOpen(beside)).toBe(false)
      // left behind by a crash
      await put('app/lockfile', '')
      expect(await oldAppOpen(beside)).toBe(false)
      await lock('app/lockfile')
      expect(await oldAppOpen(beside)).toBe(true)
      await put('user-data/settings.json', '{}')
      expect(await oldAppOpen(beside)).toBe(false)
    }
  )

  it.runIf(process.platform === 'win32')(
    'asks to close it, again until it is closed or the user gives up',
    async () => {
      await oldApp()
      setOldFolders(beside, [old])
      await put('app/lockfile', '')
      await lock('app/lockfile')
      const quit = vi.fn(async () => false)
      expect(await askToCloseOldApp(beside, quit)).toBe(false)
      expect(quit).toHaveBeenCalledOnce()
      let asked = 0
      const again = async (): Promise<boolean> => {
        if (++asked === 2) await Promise.all(locks.splice(0).map((l) => l.close()))
        return true
      }
      expect(await askToCloseOldApp(beside, again)).toBe(true)
      expect(asked).toBe(2)
    }
  )

  // the other tests write beside the project: only this one, when it can, needs another disk
  const elsewhere = homedir()
  it.runIf(parse(elsewhere).root !== parse(tmpdir()).root)(
    'is really copied from another disk',
    async () => {
      await oldApp()
      const far = await mkdtemp(join(elsewhere, '.gh-user-'))
      try {
        setOldFolders(far, [old])
        await bringOldData(far)
        await vi.waitFor(async () =>
          expect(await readFile(join(far, 'images', image), 'utf8')).toBe('picture')
        )
        await vi.waitFor(() => stat(join(far, 'old-data-copied')), 10_000)
        expect(await loadSettings(join(far, 'settings.json'))).toEqual(settings)
        expect((await stat(join(old, 'images', image))).nlink).toBe(1)
      } finally {
        await rm(far, { recursive: true, force: true, maxRetries: 5 })
      }
    }
  )
})
