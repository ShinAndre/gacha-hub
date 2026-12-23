import { existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { resolveImage } from '../../src/main/images'
import { createHandlers } from '../../src/main/ipc'

const hook = vi.hoisted(() => ({ beforeRemoval: null as ((path: string) => Promise<void>) | null }))
vi.mock('node:fs/promises', async (original) => {
  const fs = await original<typeof import('node:fs/promises')>()
  return {
    ...fs,
    rm: async (...args: Parameters<typeof fs.rm>) => {
      await hook.beforeRemoval?.(String(args[0]))
      return fs.rm(...args)
    }
  }
})

const png = Buffer.from('\x89PNG\r\n\x1a\n', 'latin1')
let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'gh-race-'))
})
afterEach(() => rm(dir, { recursive: true, force: true, maxRetries: 5 }))

it('a download that ends during the removal is written after it, so it is really there', async () => {
  const images = join(dir, 'images')
  const h = createHandlers({ userData: dir, getWindow: () => null, providers: [] }, async () => {})
  const old = await resolveImage(images, 'https://x.test/old.png', async () => png)
  let arrives: ((data: Buffer) => void) | undefined
  const download = resolveImage(
    images,
    'https://x.test/new.png',
    () => new Promise((r) => (arrives = r))
  )
  await vi.waitFor(() => expect(arrives).toBeDefined())
  hook.beforeRemoval = async (path) => {
    if (path !== images) return
    arrives?.(png)
    // more than enough to be written, if nothing holds it
    await new Promise((r) => setTimeout(r, 200))
  }
  try {
    await h.clearCache()
  } finally {
    hook.beforeRemoval = null
  }
  expect(existsSync((await download).path)).toBe(true)
  expect(existsSync(old.path)).toBe(false)
})

it('images that keep arriving do not make "Clear cache" fail', async () => {
  const h = createHandlers({ userData: dir, getWindow: () => null, providers: [] }, async () => {})
  let go = true
  let n = 0
  const download = async (): Promise<void> => {
    while (go) await resolveImage(join(dir, 'images'), `https://x.test/${n++}.png`, async () => png)
  }
  const downloads = Array.from({ length: 20 }, download)
  try {
    for (let i = 0; i < 5; i++) await h.clearCache()
  } finally {
    go = false
    await Promise.all(downloads)
  }
}, 30_000)
