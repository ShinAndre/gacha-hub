import { readFileSync } from 'node:fs'
import { join } from 'node:path'

export const fixture = (name: string): string =>
  readFileSync(join(__dirname, '../../../fixtures/czn', name), 'utf8')
