import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MISSING_NAME, readTextRows, requireNames } from '../../src/main/providers/tier-label'
import { resolveTier } from '../../src/shared/tiers'
import type { TierList } from '../../src/shared/types'

const warn = vi.spyOn(console, 'warn')
beforeEach(() => void warn.mockReset().mockImplementation(() => {}))
afterEach(() => void warn.mockReset())

const modes = (...names: string[]): TierList['modes'] => [
  { mode: 'Overall', tiers: ['S'], entries: names.map((sourceName) => ({ characterId: null, sourceName, tier: 'S' })) }
]

describe('requireNames', () => {
  it('logs one or two characters without a name and refuses more', () => {
    requireNames('X', modes('A'))
    expect(warn).not.toHaveBeenCalled()
    requireNames('X', modes('A', MISSING_NAME, MISSING_NAME))
    expect(warn).toHaveBeenCalledOnce()
    expect(() => requireNames('X', [...modes(MISSING_NAME, MISSING_NAME), ...modes(MISSING_NAME)])).toThrow(/X: 3 /)
  })
  it('two of them stay two entries', () => {
    const list = { source: 'X', sourceUrl: 'https://x.test', modes: modes(MISSING_NAME, MISSING_NAME) }
    expect(resolveTier(list, [], 'hsr').modes[0].entries).toHaveLength(2)
  })
})

describe('readTextRows', () => {
  const good: [string, string][] = [['S', 'Kafka, Dr. Ratio, March 7th'], ['A', 'Topaz & Numby, Kafka']]
  const read = (label: string, text: string): ReturnType<typeof readTextRows> => readTextRows('X', [...good, [label, text]])

  it('splits the names and keeps the first tier of a name listed again', () => {
    const { tiers, entries } = readTextRows('X', [...good, ['B', '-'], ['', '']])
    expect(tiers).toEqual(['S', 'A'])
    expect(entries.map((e) => [e.sourceName, e.tier])).toEqual([
      ['Kafka', 'S'], ['Dr. Ratio', 'S'], ['March 7th', 'S'], ['Topaz & Numby', 'A']
    ])
  })
  it.each([
    ['Note', 'Ratings change, often'],
    ['', 'We update this list after every patch.'],
    ['Note', 'Kafka, Dr. Ratio, March 7th and others moved up, see below.'],
    ['Changes', 'Kafka, March 7th']
  ])('skips and logs the note "%s | %s"', (label, text) => {
    expect(read(label, text).entries).toHaveLength(4)
    expect(warn).toHaveBeenCalledOnce()
  })
  it.each([
    ['Best', 'Seele, Dan Heng Imbibitor Lunae, The Herta'],
    ['', 'Seele, Blade'],
    ['SS Tier', 'Seele'],
    ['Best', 'Seele, Kafka, Blade, and more']
  ])('throws for the tier "%s | %s", whose characters would be lost', (label, text) => {
    expect(() => read(label, text)).toThrow(/X.*tier label/)
  })
})
