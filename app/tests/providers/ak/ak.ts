import { readFileSync } from 'node:fs'
import { join } from 'node:path'

export const fixture = (name: string): string =>
  readFileSync(join(__dirname, '../../../fixtures/ak', name), 'utf8')
export const json = (name: string): unknown => JSON.parse(fixture(name))
export const CLASSES = [
  'Vanguard',
  'Guard',
  'Defender',
  'Sniper',
  'Caster',
  'Medic',
  'Supporter',
  'Specialist'
]
