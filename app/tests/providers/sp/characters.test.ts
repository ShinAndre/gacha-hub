import { describe, expect, it } from 'vitest'
import { characterImageUrls } from '../../../src/main/images'
import { parseSpCharacters, spCharacters } from '../../../src/main/providers/sp/characters'
import { fixture } from './sp'

const page = fixture('characters.html')
const list = parseSpCharacters([page])
const byName = (name: string): (typeof list)[number] => list.find((c) => c.name === name)!

describe('parseSpCharacters', () => {
  it('gives 20 characters without repeated ids or names', () => {
    expect(list).toHaveLength(20)
    expect(new Set(list.map((c) => c.id)).size).toBe(20)
    expect(new Set(list.map((c) => c.name)).size).toBe(20)
    expect(spCharacters.schema.safeParse(list).success).toBe(true)
  })
  it('maps Detective, whose card has another file name', () => {
    expect(byName('Detective')).toEqual({
      id: 'detective',
      game: 'sp',
      name: 'Detective',
      rarity: 5,
      element: 'Gravitas',
      path: 'Hero',
      icon: 'https://www.gacha.gg/img/silver-palace/chars/detective-face.webp',
      art: 'https://www.gacha.gg/img/silver-palace/chars/detective-v2-card.webp',
      portrait: 'https://www.gacha.gg/img/silver-palace/chars/detective-full.webp'
    })
  })
  it('writes Cinderella without the quotes of the page, like the tier lists', () => {
    expect(byName('Cinderella').id).toBe('cinderella')
  })
  it('has rarity, element and role of everyone, and three pictures', () => {
    expect(list.filter((c) => c.rarity === 5)).toHaveLength(8)
    expect(list.filter((c) => c.rarity === 4)).toHaveLength(12)
    expect(list.every((c) => c.element && c.path)).toBe(true)
    expect(characterImageUrls(list)).toHaveLength(60)
  })
  it.each(['element', 'role', 'rarityLabel', 'name', 'slug'])(
    'throws when %s is renamed',
    (field) => {
      const renamed = page.replaceAll(`\\"${field}\\":`, `\\"${field}2\\":`)
      expect(renamed).not.toBe(page)
      expect(() => parseSpCharacters([renamed])).toThrow(/gacha\.gg/)
    }
  )
  it('throws below 15 characters', () => {
    expect(() => parseSpCharacters(['<html></html>'])).toThrow(/gacha\.gg/)
    // a page that is complete by its own count, but too short
    const few = page.replace(
      /(\\"chars\\":\[(?:\{.*?\},){13}\{.*?\}),.*?\](,\\"total\\":)20/,
      '$1]$214'
    )
    expect(() => parseSpCharacters([few])).toThrow(/14 characters, expected at least 15/)
  })
})
