import { describe, it, expect } from 'vitest'
import { normalizeName, matchCharacter } from '../../src/shared/names'
import type { Character } from '../../src/shared/types'

const mk = (id: string, name: string): Character => ({
  id, game: 'hsr', name, rarity: 5, icon: '', art: ''
})
const chars = [mk('1005', 'Kafka'), mk('1213', 'Dan Heng • Imbibitor Lunae'), mk('1112', 'Topaz & Numby')]

describe('normalizeName', () => {
  it('strips punctuation and spaces', () => {
    expect(normalizeName('Dan Heng • Imbibitor Lunae')).toBe('danhengimbibitorlunae')
    expect(normalizeName('Topaz & Numby')).toBe('topaznumby')
  })
  it('strips diacritics', () => {
    expect(normalizeName('Jiaoqiù Éé')).toBe('jiaoqiuee')
  })
})

describe('matchCharacter', () => {
  it('matches directly', () => {
    expect(matchCharacter('Kafka', chars)?.id).toBe('1005')
    expect(matchCharacter('topaz and numby'.replace('and', '&'), chars)?.id).toBe('1112')
  })
  it('matches via alias', () => {
    const aliases = { imbibitorlunae: 'danhengimbibitorlunae' }
    expect(matchCharacter('Imbibitor Lunae', chars, aliases)?.id).toBe('1213')
  })
  it('returns null for input that normalizes to empty', () => {
    const withSymbol = [...chars, mk('9', '★')]
    expect(matchCharacter('★★', withSymbol)).toBeNull()
  })
  it('ignores inherited Object.prototype keys as aliases', () => {
    expect(matchCharacter('constructor', chars)).toBeNull()
    expect(matchCharacter('constructor', chars, {})).toBeNull()
  })
  it('returns null when unknown', () => {
    expect(matchCharacter('Personaggio Inesistente', chars)).toBeNull()
  })
})
