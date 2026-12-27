import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import type { BenchFiles } from '../../../src/main/providers/bench/hsr'
import { partOf } from '../../../src/main/providers/ranking/hsr'
import { CARES, DOUBTS, HELPS, PLANS, RELEASED } from '../../../src/main/providers/ranking/hsr-kits'

const characters = JSON.parse(
  readFileSync(join(__dirname, '../../../fixtures/hsr/characters.json'), 'utf8')
) as BenchFiles['characters']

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
  for (const id of ids) expect(Object.keys(characters)).toContain(id)
})
