import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readCache, writeCache } from '../../src/main/cache'
import type { Cached } from '../../src/shared/types'

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'gh-cache-'))
})
afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

const sample: Cached<{ n: number }> = {
  providerId: 'p1',
  sourceUrl: 'https://a.test',
  fetchedAt: '2026-01-01T00:00:00.000Z',
  data: { n: 1 }
}

describe('cache', () => {
  it('returns null when missing', async () => {
    expect(await readCache(dir, 'nope')).toBeNull()
  })

  it('round-trips', async () => {
    await writeCache(dir, sample)
    expect(await readCache(dir, 'p1')).toEqual(sample)
  })

  it('creates the directory and leaves no temp files', async () => {
    const sub = join(dir, 'nested', 'deep')
    await writeCache(sub, sample)
    expect(await readdir(sub)).toEqual(['p1.json'])
  })

  it('returns null on corrupt file', async () => {
    const { writeFile } = await import('node:fs/promises')
    await writeFile(join(dir, 'bad.json'), '{not json')
    expect(await readCache(dir, 'bad')).toBeNull()
  })
})
