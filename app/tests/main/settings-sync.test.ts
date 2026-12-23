import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import { writeCacheFile } from '../../src/main/files'
import { saveSettings, DEFAULT_SETTINGS } from '../../src/main/settings'

const steps = vi.hoisted(() => [] as string[])
vi.mock('node:fs/promises', async (original) => {
  const fs = await original<typeof import('node:fs/promises')>()
  return {
    ...fs,
    open: async (...args: Parameters<typeof fs.open>) => {
      const file = await fs.open(...args)
      const sync = file.sync.bind(file)
      file.sync = async () => {
        steps.push('sync')
        await sync()
      }
      return file
    },
    rename: async (from: string, to: string) => {
      steps.push('rename')
      return fs.rename(from, to)
    }
  }
})

it('settings are on the disk before they take the place of the old ones; the cache does not need it', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'gh-sync-'))
  await saveSettings(join(dir, 'settings.json'), DEFAULT_SETTINGS)
  expect(steps).toEqual(['sync', 'rename'])
  steps.length = 0
  await writeCacheFile(join(dir, 'x.json'), '{}')
  expect(steps).toEqual(['rename'])
  await rm(dir, { recursive: true, force: true, maxRetries: 5 })
})
