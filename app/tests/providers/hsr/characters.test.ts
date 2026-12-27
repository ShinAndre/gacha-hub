import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { characterImageUrls } from '../../../src/main/images'
import {
  hsrCharacters,
  parseCharacters,
  parseRoster
} from '../../../src/main/providers/hsr/characters'
import { providersFor } from '../../../src/main/providers/registry'

const json = JSON.parse(
  readFileSync(join(__dirname, '../../../fixtures/hsr/characters.json'), 'utf8')
)

describe('parseCharacters', () => {
  const list = parseCharacters(json)
  it('returns > 50 entries', () => expect(list.length).toBeGreaterThan(50))
  it('maps Kafka', () => {
    const k = list.find((c) => c.id === '1005')!
    expect(k.name).toBe('Kafka')
    expect(k.rarity).toBe(5)
    expect(k.game).toBe('hsr')
    expect(k.element).toBe('Thunder')
    expect(k.path).toBe('Warlock')
    expect(k.icon).toMatch(/^https:\/\/.*icon\/character\/1005\.png$/)
    expect(k.art).toMatch(/image\/character_preview\/1005\.png$/)
  })
  it('drops entries without name or id, keeps the rest', () => {
    const r = parseCharacters({
      a: { id: '1', name: 'A', rarity: 4 },
      b: { id: '2', rarity: 4 },
      c: { name: 'C' }
    })
    expect(r.map((c) => c.id)).toEqual(['1'])
  })
  it('non-object input gives empty list', () => expect(parseCharacters(null)).toEqual([]))
  it('schema validates parsed fixture', () =>
    expect(() => hsrCharacters.schema.parse(list)).not.toThrow())
})

describe('parseRoster', () => {
  const entries = Object.entries(json as Record<string, Record<string, unknown>>)
  it('is the whole list of the fixture', () =>
    expect(parseRoster(json)).toEqual(parseCharacters(json)))
  it('throws below 70 characters', () => {
    expect(() => parseRoster(Object.fromEntries(entries.slice(0, 60)))).toThrow(
      /StarRailRes.*at least 70/
    )
    expect(() => parseRoster(null)).toThrow()
  })
  it.each(['element', 'path', 'rarity'])('throws when %s is renamed', (field) => {
    const renamed = entries.map(([id, { [field]: value, ...rest }]) => [
      id,
      { ...rest, [`${field}2`]: value }
    ])
    expect(() => parseRoster(Object.fromEntries(renamed))).toThrow(/StarRailRes/)
  })
})

describe('Trailblazer placeholders', () => {
  const list = parseCharacters(json)
  it('no braces, one Destruction card with lowest id', () => {
    expect(list.some((c) => c.name.includes('{'))).toBe(false)
    const d = list.filter((c) => c.name === 'Trailblazer (Destruction)')
    expect(d).toHaveLength(1)
    expect(d[0].id).toBe('8001')
  })
  it('drops entries without rarity', () =>
    expect(parseCharacters({ a: { id: '1', name: 'A' } })).toEqual([]))
})

describe('characterImageUrls', () => {
  it('icon, art and portrait per character', () => {
    const urls = characterImageUrls(parseCharacters(json).filter((c) => c.id === '1005'))
    expect(urls).toHaveLength(3)
    expect(urls[2]).toMatch(/image\/character_portrait\/1005\.png$/)
  })
  it('uses the portrait of the roster, without repeated or empty addresses', () => {
    const c = {
      id: '1',
      game: 'zzz' as const,
      name: 'A',
      rarity: 0,
      icon: 'https://x.test/i.png',
      art: 'https://x.test/a.png'
    }
    expect(
      characterImageUrls([
        { ...c, portrait: 'https://x.test/p.png' },
        { ...c, icon: '' }
      ])
    ).toEqual(['https://x.test/i.png', 'https://x.test/a.png', 'https://x.test/p.png'])
  })
})

describe('registry', () => {
  it('hsr has characters, tier, codes, banners, farming and skills providers', () => {
    expect(providersFor('hsr').map((p) => p.id)).toEqual([
      'hsr.characters',
      'hsr.tier.game8',
      'hsr.tier.beebom',
      'hsr.tier.calculated',
      'hsr.buildindex.game8',
      'hsr.codes.hoyo',
      'hsr.codes.pocketgamer',
      'hsr.banners.gachagg',
      'hsr.banners.hoyolab',
      'hsr.banners.game8',
      'hsr.farming.game8',
      'hsr.skills.hoyowiki'
    ])
  })
})
