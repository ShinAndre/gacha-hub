import { expect, it } from 'vitest'
import { pocketgamerFacts } from '../../src/main/providers/pocketgamer'

it('reads the version after "Updated on", in the first 20 only', () => {
  const page = (before: number): string =>
    `<html><body>${'<p>Updated on Monday.</p>'.repeat(before)}<p>Updated on December 7, 2026 - Version: 1.2</p></body></html>`
  expect(pocketgamerFacts(page(19)).version).toBe('1.2')
  expect(pocketgamerFacts(page(20)).version).toBeUndefined()
})
