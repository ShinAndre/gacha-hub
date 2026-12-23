import { describe, expect, it } from 'vitest'
import { characterImageUrls } from '../../../src/main/images'
import { cznCharacters, parseCznCharacters } from '../../../src/main/providers/czn/characters'
import { fixture } from './czn'

const page = fixture('characters.html')
const list = parseCznCharacters([page])

describe('parseCznCharacters', () => {
  it('gives 41 combatants without repeated ids or names', () => {
    expect(list).toHaveLength(41)
    expect(new Set(list.map((c) => c.id)).size).toBe(41)
    expect(new Set(list.map((c) => c.name)).size).toBe(41)
    expect(cznCharacters.schema.safeParse(list).success).toBe(true)
  })
  it('maps Mei Lin', () => {
    expect(list.find((c) => c.name === 'Mei Lin')).toEqual({
      id: 'mei-lin',
      game: 'czn',
      name: 'Mei Lin',
      rarity: 5,
      element: 'Passion',
      path: 'Striker',
      icon: 'https://www.gacha.gg/img/chaos-zero-nightmare/dm/chars/mei-lin-face.webp',
      art: 'https://www.gacha.gg/img/chaos-zero-nightmare/dm/chars/mei-lin-tile.webp',
      portrait: 'https://www.gacha.gg/img/chaos-zero-nightmare/dm/chars/mei-lin-splash.webp'
    })
  })
  it('uses the attributes and classes of the game', () => {
    expect([...new Set(list.map((c) => c.element))].sort()).toEqual([
      'Instinct',
      'Justice',
      'Order',
      'Passion',
      'Void'
    ])
    expect([...new Set(list.map((c) => c.path))].sort()).toEqual([
      'Controller',
      'Hunter',
      'Psionic',
      'Ranger',
      'Striker',
      'Vanguard'
    ])
    expect(characterImageUrls(list)).toHaveLength(123)
  })
  it('throws when the page is only partly there', () => {
    expect(() => parseCznCharacters([page.replace('\\"total\\":41', '\\"total\\":60')])).toThrow(
      /41 of 60/
    )
    expect(() => parseCznCharacters(['<html></html>'])).toThrow(/gacha\.gg/)
  })
})
