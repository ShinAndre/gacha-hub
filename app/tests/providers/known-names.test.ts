import { describe, expect, it } from 'vitest'
import { charactersIn, knownNames } from '../../src/main/providers/known-names'
import type { Character } from '../../src/shared/types'

const mk = (id: string, name: string, aliases?: string[]): Character => ({
  id,
  game: 'ef',
  name,
  rarity: 5,
  icon: '',
  art: '',
  aliases
})
const known = knownNames(
  [
    mk('1', 'Ember'),
    mk('2', 'Robin'),
    mk('3', 'Robin • Summeretto'),
    mk('4', 'Dr. Ratio'),
    mk('5', 'Si'),
    mk('6', 'Wilhelmina', ['Splash Queen'])
  ],
  { summeretto: 'robinsummeretto', gone: 'nobody' }
)
const find = (text: string): string[] => [...charactersIn(text, known)].sort()

describe('charactersIn', () => {
  it.each([
    ['ember - best with dr ratio', ['1', '4']],
    ['The Robin Summeretto team', ['3']],
    ['SUMMERETTO, robin', ['2', '3']],
    ["Ember's kit; splash-queen", ['1', '6']],
    ['December 12, 2026: size, silver, gone', []],
    ['Robin, Summeretto', ['2', '3']],
    ['Dr; Ratio', []],
    ['Splash / Queen | Dr', []],
    ['', []]
  ])('%s', (text, ids) => expect(find(text)).toEqual(ids))
})
