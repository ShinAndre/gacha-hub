import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import { BENCH_FILES, type BenchFiles } from '../../../src/main/providers/bench/hsr'
import { parseCharacters } from '../../../src/main/providers/hsr/characters'
import { calculatedTier, readCalculatedTier } from '../../../src/main/providers/hsr/tier-calculated'
import { partOf, type Ranked } from '../../../src/main/providers/ranking/hsr'
import { CARES, DOUBTS, HELPS, PLANS, RELEASED } from '../../../src/main/providers/ranking/hsr-kits'
import { TierListSchema } from '../../../src/shared/schemas'

const characters = JSON.parse(
  readFileSync(join(__dirname, '../../../fixtures/hsr/characters.json'), 'utf8')
) as BenchFiles['characters']
const files = { characters } as BenchFiles
const roster = parseCharacters(characters)
const ranked = (ids: string[], role: Ranked['role'] = 'DPS'): Ranked[] =>
  ids.map((id, i) => ({ id, role, score: -i, damage: 1, help: 0, care: 0 }))
const all = ranked(roster.map((c) => c.id))

it('gives each role its own tiers, shares of the ranking', () => {
  const list = calculatedTier([...all, ...ranked(['1101'], 'Support')], files, '1|d|p')
  expect(() => TierListSchema.parse(list)).not.toThrow()
  expect(list.modes.map((m) => m.mode)).toEqual(['DPS', 'Support'])
  const [dps, support] = list.modes
  const first = dps.entries.filter((e) => e.tier === 'SS')
  expect(first).toHaveLength(Math.round(roster.length / 10))
  expect(first[0].characterId).toBe(roster[0].id)
  expect(dps.entries.at(-1)!.tier).toBe('D')
  expect(support.entries[0].tier).toBe('SS')
  expect(dps.entries.find((e) => e.characterId === '1310')!.doubt).toMatch(/Super Break/)
  expect(dps.entries.find((e) => e.characterId === '1102')!.doubt).toBeUndefined()
})
it('refuses a ranking with too few characters', () => {
  expect(() => calculatedTier(all.slice(0, 20), files, '')).toThrow('20 characters calculated')
})
it('calculates again only when the files changed', async () => {
  const read = vi.fn((url: string) => Promise.resolve(`{"${url.length}":1}`))
  // nothing to rank in these files: it gets as far as the calculation
  await expect(readCalculatedTier(read, undefined, '2026-01-01')).rejects.toThrow()
  expect(read).toHaveBeenCalledTimes(BENCH_FILES.length)
  const texts = await Promise.all(read.mock.results.map((r) => r.value as Promise<string>))
  let h = 5381
  for (const c of texts.join('')) h = (Math.imul(h, 33) ^ c.charCodeAt(0)) >>> 0
  const saved = calculatedTier(all, files, `2|2026-01-01|${h.toString(36)}`)
  read.mockClear()
  expect(await readCalculatedTier(read, saved, '2026-01-01')).toBe(saved)
  expect(read).not.toHaveBeenCalled()
  const next = await readCalculatedTier(read, saved, '2026-01-02')
  expect(next.modes).toEqual(saved.modes)
  expect(next.experimental!.basis).toContain('2026-01-02')
  expect(await readCalculatedTier(read, next, '2026-01-02')).toBe(next)
  const old = { ...saved, experimental: { about: [], basis: '0|2026-01-01|x' } }
  await expect(readCalculatedTier(read, old, '2026-01-01')).rejects.toThrow()
})
it('knows how long a bonus is there from its words', () => {
  expect(partOf('Increases CRIT DMG by 20%.')).toBe(1)
  expect(partOf('When an enemy is defeated, increases ATK by 20%.')).toBe(0)
  expect(partOf('Increases the DMG of the next attack by 20%.')).toBe(0.25)
  expect(partOf('When the wearer uses their Ultimate, increases SPD by 12% for 1 turn(s).')).toBe(
    0.4
  )
})
it('has hand-read kits only for characters with a release date, once each', () => {
  const ids = Object.values(RELEASED).flatMap((v) => v.split(' '))
  expect(new Set(ids).size).toBe(ids.length)
  for (const table of [PLANS, HELPS, CARES, DOUBTS])
    for (const id of Object.keys(table)) expect(ids).toContain(id)
})
