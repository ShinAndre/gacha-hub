import { describe, expect, it } from 'vitest'
import { characterImageUrls } from '../../../src/main/images'
import { bd2Characters, parseBd2Characters } from '../../../src/main/providers/bd2/characters'
import { fixture } from './bd2'

const pages = [fixture('characters-1.html'), fixture('characters-2.html')]
const list = parseBd2Characters(pages)
const byName = (name: string): (typeof list)[number] => list.find((c) => c.name === name)!

describe('parseBd2Characters', () => {
  it('groups the 281 costumes of both pages into 88 characters', () => {
    expect(list).toHaveLength(88)
    expect(new Set(list.map((c) => c.id)).size).toBe(88)
    expect(new Set(list.map((c) => c.name)).size).toBe(88)
    expect(list.reduce((n, c) => n + 1 + (c.aliases?.length ?? 0), 0)).toBe(281)
    expect(bd2Characters.schema.safeParse(list).success).toBe(true)
  })
  it('maps Samay, listed on both pages, with the pictures of the plain character', () => {
    expect(byName('Samay')).toEqual({
      id: '619',
      game: 'bd2',
      name: 'Samay',
      rarity: 4,
      element: 'Dark',
      path: 'Magic',
      icon: 'https://www.gacha.gg/img/brown-dust-2/dm/chars/61901-card.webp',
      art: 'https://www.gacha.gg/img/brown-dust-2/dm/chars/61901-card.webp',
      portrait: 'https://www.gacha.gg/img/brown-dust-2/dm/chars/61901-standing.webp',
      aliases: ['Kind Liberator Samay', 'Kind Student Samay']
    })
  })
  it('keeps characters apart whose names end alike', () => {
    expect(byName('Justia').aliases).toContain('Kendo Club Justia')
    expect(byName('Justia').aliases).not.toContain('Sacred Justia')
    expect(byName('Sacred Justia').aliases).toEqual([
      'Pure Santa Sacred Justia',
      'Reclaimed Destiny Sacred Justia'
    ])
  })
  it('has the low rarity characters of the second page, and no name that is only a number', () => {
    const names = list.map((c) => c.name)
    expect(names).toEqual(
      expect.arrayContaining([
        'Arines',
        'Wiggle',
        'Emma',
        'Gynt',
        'Cynthia',
        'Ingrid',
        'Remnunt',
        'Maria',
        'Beatrice',
        'Rigenette',
        'Fred',
        'Carlson',
        'Julie',
        'Lisianne',
        'Lydia',
        'Lucrezia'
      ])
    )
    expect(names.filter((n) => !/[a-z]{3}/i.test(n))).toEqual([])
    expect(characterImageUrls(list)).toHaveLength(176)
  })
  it('names a character by what its costumes have in common when the plain one is not listed', () => {
    const page = pages[1]
      .replace(/\{\\"slug\\":\\"samay\\".*?\},/, '')
      .replace('\\"total\\":281', '\\"total\\":280')
    const samay = parseBd2Characters([
      pages[0].replace('\\"total\\":281', '\\"total\\":280'),
      page
    ]).find((c) => c.id === '619')!
    expect([samay.name, samay.aliases]).toEqual([
      'Samay',
      ['Kind Liberator Samay', 'Kind Student Samay']
    ])
  })
  it('throws when the second page is missing or the pictures have no number any more', () => {
    expect(() => parseBd2Characters(pages.slice(0, 1))).toThrow(/240 of 281/)
    const renamed = pages.map((p) => p.replace(/\/chars\/(\d+)-/g, '/chars/c$1x-'))
    expect(() => parseBd2Characters(renamed)).toThrow(/gacha\.gg.*number/)
  })
})
