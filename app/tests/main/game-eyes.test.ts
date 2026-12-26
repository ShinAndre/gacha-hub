import { EventEmitter } from 'node:events'
import { readFileSync } from 'node:fs'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'
import type { Worker } from 'node:worker_threads'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFaces, LIST_URL, ownerOf, type FacesDeps } from '../../src/main/faces'
import { writeFileSync } from 'node:fs'
import { createTextReader } from '../../src/main/read-text'
import { createReader } from '../../src/main/text-reader'
import { mayBeTitle } from '../../src/renderer/src/read-game'

const root = join(__dirname, '../..')

describe('the title of a stage', () => {
  const titles = JSON.parse(
    gunzipSync(readFileSync(join(root, 'fixtures/ak/titles.json.gz'))).toString()
  ) as { n: number; w: number; h: number; px: string }[]
  const picture = (n: number): { w: number; h: number; px: Uint8Array } => {
    const t = titles.find((t) => t.n === n) as (typeof titles)[0]
    return { w: t.w, h: t.h, px: new Uint8Array(Buffer.from(t.px, 'base64')) }
  }
  it('is read from the real screens', async () => {
    const read = await createTextReader(
      gunzipSync(
        readFileSync(
          join(root, 'node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz')
        )
      )
    )
    expect(read(picture(167))).toBe('PR-B-1\nInterference')
    expect(read(picture(168))).toBe('PR-B-1\nInterference')
    expect(read(picture(13))).toContain('Skirmish Drill')
    expect(read(picture(16))).toContain('Forward Operations Drill')
    expect(read(picture(25))).toContain('PR-A-2\nGuard')
  })
  it('is looked for only where white words are on a dark ground', () => {
    expect([13, 16, 25, 135, 150, 167, 168].map((n) => mayBeTitle(picture(n)))).toEqual(
      Array(7).fill(true)
    )
    // the choice of the squad, black, white
    expect(mayBeTitle(picture(165))).toBe(false)
    expect(mayBeTitle({ w: 10, h: 10, px: new Uint8Array(100) })).toBe(false)
    expect(mayBeTitle({ w: 10, h: 10, px: new Uint8Array(100).fill(255) })).toBe(false)
  })
})

describe('the thread that reads', () => {
  const thread = (): EventEmitter & {
    postMessage: ReturnType<typeof vi.fn>
    terminate: () => Promise<number>
  } => Object.assign(new EventEmitter(), { postMessage: vi.fn(), terminate: vi.fn(async () => 0) })
  const picture = { w: 1, h: 1, px: new Uint8Array(1) }

  it('answers in order, and starts again after it broke', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const threads: ReturnType<typeof thread>[] = []
    const reader = createReader(async () => {
      threads.push(thread())
      return threads.at(-1) as unknown as Worker
    })
    const two = Promise.all([reader.read(picture), reader.read(picture)])
    await vi.waitFor(() => expect(threads[0]?.postMessage).toHaveBeenCalledTimes(2))
    threads[0].emit('message', { text: 'one' })
    threads[0].emit('message', { failed: 'no' })
    expect(await two).toEqual(['one', ''])
    const lost = reader.read(picture)
    await vi.waitFor(() => expect(threads[0].postMessage).toHaveBeenCalledTimes(3))
    threads[0].emit('exit', 1)
    expect(await lost).toBe('')
    const next = reader.read(picture)
    await vi.waitFor(() => expect(threads[1]?.postMessage).toHaveBeenCalled())
    reader.close()
    expect(await next).toBe('')
    expect(await reader.read(picture)).toBe('')
    await vi.waitFor(() => expect(threads[1].terminate).toHaveBeenCalled())
  })
})

describe('the portraits', () => {
  let dir: string
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'faces-'))
  })
  afterEach(() => rm(dir, { recursive: true, force: true }))

  it('belong to an operator, and every Amiya is the same one', () => {
    expect(ownerOf('char_4041_crow_summer#9.png')).toBe('char_4041_crow')
    expect(ownerOf('char_103_angel.png')).toBe('char_103_angel')
    expect(ownerOf('char_1001_amiya2.png')).toBe('char_002_amiya')
    expect(ownerOf('trap_001_crate.png')).toBeNull()
  })

  it('adds the new outfits once a day, without asking again for those it has', async () => {
    const shipped = join(dir, 'shipped.gz')
    const blank = [Buffer.alloc(1200).toString('base64'), Buffer.alloc(400, 1).toString('base64')]
    const old = { 'char_1_a.png': ['s1', ...blank] }
    writeFileSync(shipped, gzipSync(JSON.stringify({ checked: '2026-01-01', faces: old })))
    let day = 1
    const tree = [
      { path: 'char_1_a.png', sha: 's1' },
      { path: 'char_1_a_summer#1.png', sha: 's2' },
      { path: 'char_9_unknown.png', sha: 's3' },
      { path: 'trap_1_a.png', sha: 's4' }
    ]
    const deps = {
      shipped,
      file: join(dir, 'own.json'),
      getText: vi.fn<FacesDeps['getText']>(async () => JSON.stringify({ tree })),
      getPicture: vi.fn<FacesDeps['getPicture']>(async () => Buffer.from('x')),
      decode: () => ({ w: 20, h: 20, px: new Uint8Array(1600).fill(255) }),
      known: async () => new Set(['char_1_a']),
      now: () => new Date(Date.UTC(2026, 11, day))
    } satisfies FacesDeps
    const faces = createFaces(deps)
    expect(await faces.get()).toHaveLength(1)
    expect(await faces.refresh()).toBe(true)
    expect(deps.getText).toHaveBeenCalledWith(LIST_URL)
    expect(deps.getPicture.mock.calls).toEqual([
      [expect.stringContaining('char_1_a_summer%231.png')]
    ])
    expect(await faces.get()).toHaveLength(2)
    expect(await faces.refresh()).toBe(false)
    // another start: it was kept
    day = 3
    const next = createFaces(deps)
    expect(await next.get()).toHaveLength(2)
    expect(await next.refresh()).toBe(false)
    expect(deps.getPicture).toHaveBeenCalledTimes(1)
    expect(JSON.parse(await readFile(deps.file, 'utf8')).checked).toContain('2026-12-03')
  })

  it('a picture that fails is asked for again at the next look', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const shipped = join(dir, 'shipped.gz')
    writeFileSync(shipped, gzipSync(JSON.stringify({ checked: '', faces: {} })))
    const getPicture = vi.fn<FacesDeps['getPicture']>(async () => {
      throw new Error('off')
    })
    const faces = createFaces({
      shipped,
      file: join(dir, 'own.json'),
      getText: async () => JSON.stringify({ tree: [{ path: 'char_1_a.png', sha: 's' }] }),
      getPicture,
      decode: () => null,
      known: async () => new Set(['char_1_a'])
    })
    await faces.refresh()
    await faces.refresh()
    expect(getPicture).toHaveBeenCalledTimes(2)
  })
})
