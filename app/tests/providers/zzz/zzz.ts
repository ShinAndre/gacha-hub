import { readFileSync } from 'node:fs'
import { join } from 'node:path'

export const fixture = (name: string): string =>
  readFileSync(join(__dirname, '../../../fixtures/zzz', name), 'utf8')
export const json = (name: string): unknown => JSON.parse(fixture(name))
