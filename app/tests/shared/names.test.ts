import { describe, it, expect } from 'vitest'
import { HSR_ALIASES, normalizeName, matchCharacter } from '../../src/shared/names'
import type { Character } from '../../src/shared/types'

const mk = (id: string, name: string): Character => ({
  id,
  game: 'hsr',
  name,
  rarity: 5,
  icon: '',
  art: ''
})
const chars = [
  mk('1005', 'Kafka'),
  mk('1213', 'Dan Heng • Imbibitor Lunae'),
  mk('1112', 'Topaz & Numby')
]

describe('normalizeName', () => {
  it('strips punctuation and spaces', () => {
    expect(normalizeName('Dan Heng • Imbibitor Lunae')).toBe('danhengimbibitorlunae')
    expect(normalizeName('Topaz & Numby')).toBe('topaznumby')
  })
  it('strips diacritics', () => {
    expect(normalizeName('Jiaoqiù Éé')).toBe('jiaoqiuee')
    expect(normalizeName('Młynar')).toBe('mlynar')
  })
})

describe('matchCharacter', () => {
  it('matches directly', () => {
    expect(matchCharacter('Kafka', chars)?.id).toBe('1005')
    expect(matchCharacter('topaz & numby', chars)?.id).toBe('1112')
  })
  it('matches via alias', () => {
    const aliases = { imbibitorlunae: 'danhengimbibitorlunae' }
    expect(matchCharacter('Imbibitor Lunae', chars, aliases)?.id).toBe('1213')
  })
  it('matches the other names of a character, after the real ones', () => {
    const base = mk('1', 'Wilhelmina')
    const roster = [{ ...base, aliases: ['Splash Queen', 'Kafka'] }, mk('2', 'Kafka')]
    expect(matchCharacter('Splash Queen', roster)?.name).toBe('Wilhelmina')
    expect(matchCharacter('Kafka', roster)?.id).toBe('2')
    expect(matchCharacter('Splsh Queen', roster, { splshqueen: 'splashqueen' })?.id).toBe('1')
  })
  it('Honkai Star Rail aliases never pick a character of another game', () => {
    const zzz = ['Nova Scott', 'Topazia', 'Ellen'].map((name, i) => ({
      ...mk(String(i), name),
      game: 'zzz' as const
    }))
    for (const alias of Object.keys(HSR_ALIASES))
      expect(matchCharacter(alias, zzz, HSR_ALIASES)).toBeNull()
    // a character really called like that is found by its own name
    const nova = { ...mk('9', 'Nova'), game: 'zzz' as const }
    expect(matchCharacter('Nova', [...zzz, nova], HSR_ALIASES)).toBe(nova)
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
    expect(matchCharacter('Nonexistent Character', chars)).toBeNull()
  })
})
