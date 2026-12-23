import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { CLEAR_LIMITS, removeFolder, writeFileAtomic } from '../../src/main/files'
import { createHandlers } from '../../src/main/ipc'
import { createVideoChecker } from '../../src/main/videos'
import { DISK_STUCK } from '../../src/shared/disk'

/** Files and folders whose operation waits until it is released. */
const stuck = vi.hoisted(() => new Map<string, Promise<void>>())
vi.mock('node:fs/promises', async (original) => {
  const fs = await original<typeof import('node:fs/promises')>()
  return {
    ...fs,
    rename: async (from: string, to: string) => {
      await stuck.get(to)
      return fs.rename(from, to)
    },
    rm: async (path: string, options?: Parameters<typeof fs.rm>[1]) => {
      await stuck.get(path)
      return fs.rm(path, options)
    }
  }
})

const block = (path: string): (() => void) => {
  let release: () => void = () => {}
  stuck.set(path, new Promise((r) => (release = r)))
  return () => {
    stuck.delete(path)
    release()
  }
}

let dir: string
const limits = { ...CLEAR_LIMITS }
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'gh-stuck-'))
  Object.assign(CLEAR_LIMITS, { writes: 50, removal: 50 })
})
afterEach(async () => {
  Object.assign(CLEAR_LIMITS, limits)
  await rm(dir, { recursive: true, force: true, maxRetries: 5 })
})

it('a write that never ends stops the removal with a clear error, and nothing is deleted', async () => {
  const folder = join(dir, 'data')
  const file = join(folder, 'new.json')
  await mkdir(folder)
  await writeFile(join(folder, 'old.json'), 'old')
  const release = block(file)
  const write = writeFileAtomic(file, 'new')
  await expect(removeFolder(folder)).rejects.toThrow(DISK_STUCK)
  // new files are saved again, and the late one does not start the abandoned removal
  await writeFileAtomic(join(folder, 'other.json'), 'other')
  release()
  await write
  await new Promise((r) => setTimeout(r, 20))
  expect((await readdir(folder)).sort()).toEqual(['new.json', 'old.json', 'other.json'])
  await removeFolder(folder)
  expect(existsSync(folder)).toBe(false)
})

it('while a removal hangs new files are refused, not deleted by it later', async () => {
  const folder = join(dir, 'images')
  await mkdir(folder)
  const release = block(folder)
  const removal = removeFolder(folder)
  const during = writeFileAtomic(join(folder, 'during.png'), 'x')
  await expect(removal).rejects.toThrow(DISK_STUCK)
  await expect(during).rejects.toThrow(DISK_STUCK)
  await expect(writeFileAtomic(join(folder, 'after.png'), 'x')).rejects.toThrow(DISK_STUCK)
  await expect(removeFolder(folder)).rejects.toThrow(DISK_STUCK)
  release()
  await vi.waitFor(() => expect(existsSync(folder)).toBe(false))
  await writeFileAtomic(join(folder, 'later.png'), 'x')
  expect(await readdir(folder)).toEqual(['later.png'])
})

it('"Clear cache" ends with the error and still clears the other folder', async () => {
  await mkdir(join(dir, 'images'))
  await mkdir(join(dir, 'data'))
  const h = createHandlers({ userData: dir, getWindow: () => null, providers: [] }, async () => {})
  const release = block(join(dir, 'data'))
  await expect(h.clearCache()).rejects.toThrow(DISK_STUCK)
  expect((await readdir(dir)).map((n) => basename(n))).not.toContain('images')
  release()
})

it('the facts about videos being saved do not hold it for ever either', async () => {
  const release = block(join(dir, 'youtube.videos.json'))
  const videos = createVideoChecker(dir, async () => ({ author_name: 'a', author_url: 'u', width: 2, height: 1 }))
  const check = videos.check('aaaaaaaaaaa')
  await vi.waitFor(async () => expect((await readdir(dir)).join()).toContain('.tmp'))
  const remove = vi.fn()
  await expect(videos.clearing(remove)).rejects.toThrow(DISK_STUCK)
  expect(remove).not.toHaveBeenCalled()
  release()
  await check
})
