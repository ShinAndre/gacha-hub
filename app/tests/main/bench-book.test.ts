import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createBenchBook } from '../../src/main/bench-book'
import {
  DEFAULT_SETTINGS,
  loadSettings,
  updateSettings,
  type Settings
} from '../../src/main/settings'
import { BENCH_START_LEVELS, type BenchBuild } from '../../src/shared/bench'
import type { Character } from '../../src/shared/types'

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'gh-bench-'))
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(async () => {
  vi.restoreAllMocks()
  await rm(dir, { recursive: true, force: true, maxRetries: 5 })
})
const ann = { id: '1', game: 'hsr', name: 'Ann' } as unknown as Character

it('asks only for a character of the list, of a game that has the test', async () => {
  const getLargeText = vi.fn(async () => '{}')
  const book = createBenchBook({
    cacheDir: dir,
    getLargeText,
    writeCache: async () => {},
    isDisabled: async () => false,
    getRoster: async () => [ann]
  })
  await expect(book.getBench('ak', '1')).rejects.toThrow('No build test')
  await expect(book.getBench('hsr', '../x')).rejects.toThrow('Unknown character')
  expect(getLargeText).not.toHaveBeenCalled()
  const { state, data } = await book.getBench('hsr', '1')
  expect([state.state, state.kind, data]).toEqual(['error', 'bench', null])
  const asked = getLargeText.mock.calls.length
  // the files are shared by all the characters
  book.forget()
  await Promise.all([book.getBench('hsr', '1'), book.getBench('hsr', '1')])
  expect(getLargeText).toHaveBeenCalledTimes(asked * 2)
})

const build: BenchBuild = {
  level: 80,
  cone: '5',
  coneLevel: 80,
  rank: 1,
  eidolon: 0,
  levels: BENCH_START_LEVELS,
  locked: [],
  sets: ['7', '7'],
  planar: '8',
  mains: { head: 'a', hands: 'b', body: 'c', feet: 'd', sphere: 'e', rope: 'f' },
  mainValues: {},
  subs: { CriticalChanceBase: 0.1 },
  counts: {},
  uses: {},
  turns: 3,
  enemies: 1,
  enemyLevel: 90,
  weak: true,
  broken: false,
  toughness: 90,
  team: {}
}
it('saves the builds of each character beside those of the others', async () => {
  const file = join(dir, 'settings.json')
  await updateSettings(file, { bench: { 'hsr:1': { a: build, b: build } } })
  await updateSettings(file, { bench: { 'hsr:2': { a: build, b: { ...build, rank: 5 } } } })
  const saved: Settings = await loadSettings(file)
  expect(Object.keys(saved.bench ?? {})).toEqual(['hsr:1', 'hsr:2'])
  expect(saved.bench?.['hsr:2'].b.rank).toBe(5)
  const wrong = { 'hsr:1': { a: build, b: { ...build, rank: 9 } } }
  await expect(updateSettings(file, { bench: wrong })).rejects.toThrow()
  // one that cannot be read does not take the others with it
  const { writeFile } = await import('node:fs/promises')
  await writeFile(
    file,
    JSON.stringify({ ...DEFAULT_SETTINGS, bench: { ...saved.bench, ...wrong } })
  )
  expect(Object.keys((await loadSettings(file)).bench ?? {})).toEqual(['hsr:2'])
})

it('reads the files of Fate/Grand Order and those of the Servant, and keeps its builds apart', async () => {
  const asked: string[] = []
  const book = createBenchBook({
    cacheDir: dir,
    getLargeText: async (url) => (asked.push(url), '{}'),
    writeCache: async () => {},
    isDisabled: async () => false,
    getRoster: async (game) => [{ ...ann, game }]
  })
  const { state, data } = await book.getBench('fgo', '1')
  expect([state.state, state.label, data]).toEqual(['error', 'Atlas Academy (build test)', null])
  expect(asked.some((u) => u.endsWith('/nice/NA/servant/1'))).toBe(true)
  expect(asked.some((u) => u.endsWith('/nice_equip.json'))).toBe(true)
  const file = join(dir, 'settings.json')
  await expect(
    updateSettings(file, { fgoBench: { 'fgo:1': { a: build, b: build } } })
  ).rejects.toThrow()
})
