import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { z } from 'zod'
import { readCache, writeCache } from '../../src/main/cache'
import type { Cached } from '../../src/shared/types'

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'gh-cache-'))
})
afterEach(async () => {
  vi.restoreAllMocks()
  await rm(dir, { recursive: true, force: true, maxRetries: 5 })
})

const sample: Cached<{ n: number }> = {
  providerId: 'p1',
  sourceUrl: 'https://a.test',
  fetchedAt: '2026-01-01T00:00:00.000Z',
  data: { n: 1 }
}

const schema = z.object({ n: z.number() })

describe('cache', () => {
  it('returns null when missing', async () => {
    expect(await readCache(dir, 'nope', schema)).toBeNull()
  })

  it('round-trips', async () => {
    await writeCache(dir, sample)
    expect(await readCache(dir, 'p1', schema)).toEqual(sample)
  })

  it('creates the directory and leaves no temp files', async () => {
    const sub = join(dir, 'nested', 'deep')
    await writeCache(sub, sample)
    expect(await readdir(sub)).toEqual(['p1.json'])
  })

  it('returns null on corrupt file', async () => {
    await writeFile(join(dir, 'bad.json'), '{not json')
    expect(await readCache(dir, 'bad', schema)).toBeNull()
  })

  it('data that does not fit the schema counts as missing and stays on disk until good data arrives', async () => {
    const file = join(dir, 'p1.json')
    const bad = JSON.stringify({ ...sample, data: { n: 'one' } })
    await writeFile(file, bad)
    expect(await readCache(dir, 'p1', schema)).toBeNull()
    expect(await readFile(file, 'utf8')).toBe(bad)
    await writeCache(dir, sample)
    expect(await readCache(dir, 'p1', schema)).toEqual(sample)
  })

  it('a copy from before an optional field was added is still valid', async () => {
    await writeCache(dir, sample)
    const newer = schema.extend({ added: z.string().optional() })
    expect((await readCache(dir, 'p1', newer))?.data).toEqual({ n: 1 })
  })

  it('overwrites the earlier copy', async () => {
    await writeCache(dir, sample)
    await writeCache(dir, { ...sample, data: { n: 2 } })
    expect((await readCache(dir, 'p1', schema))?.data).toEqual({ n: 2 })
  })

  it('writes started in the same millisecond do not share a temporary file', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(1)
    const ids = Array.from({ length: 20 }, (_, i) => `p${i % 2}`)
    await Promise.all(
      ids.map((providerId, n) => writeCache(dir, { ...sample, providerId, data: { n } }))
    )
    expect((await readdir(dir)).sort()).toEqual(['p0.json', 'p1.json'])
  })

  it('writes survive the folder being removed meanwhile', async () => {
    const sub = join(dir, 'cache')
    const writes = Array.from({ length: 40 }, (_, n) =>
      writeCache(sub, { ...sample, providerId: `p${n}`, data: { n } })
    )
    const clears = Array.from({ length: 3 }, () =>
      rm(sub, { recursive: true, force: true, maxRetries: 5, retryDelay: 20 })
    )
    await Promise.all([...writes, ...clears])
    await writeCache(sub, sample)
    expect((await readdir(sub)).filter((f) => f.endsWith('.tmp'))).toEqual([])
  })
})
