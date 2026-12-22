import { describe, expect, it } from 'vitest'
import { characterImageUrls } from '../../../src/main/images'
import { efCharacters, parseEfCharacters } from '../../../src/main/providers/ef/characters'
import { json } from './ef'

const avatars = json('avatars.json') as Record<string, unknown>
const locs = json('locs.json')
const list = parseEfCharacters(avatars, locs)
const byName = (name: string): (typeof list)[number] => list.find((c) => c.name === name)!

describe('parseEfCharacters', () => {
  it('gives 36 operators without repeated ids or names, Endministrator once', () => {
    expect(list).toHaveLength(36)
    expect(new Set(list.map((c) => c.id)).size).toBe(36)
    expect(new Set(list.map((c) => c.name)).size).toBe(36)
    expect(list.filter((c) => c.name === 'Endministrator')).toHaveLength(1)
    expect(efCharacters.schema.safeParse(list).success).toBe(true)
  })
  it('maps Last Rite, with the wiki pictures', () => {
    expect(byName('Last Rite')).toEqual({
      id: 'chr_0026_lastrite',
      game: 'ef',
      name: 'Last Rite',
      rarity: 6,
      element: 'Cryo',
      path: 'Striker',
      icon: 'https://endfield.wiki.gg/images/Last_Rite_icon.png',
      art: 'https://endfield.wiki.gg/images/Last_Rite_Banner.png',
      portrait: 'https://endfield.wiki.gg/images/Last_Rite_Banner.png'
    })
  })
  it('uses the names shown in the game for elements and classes', () => {
    expect([...new Set(list.map((c) => c.element))].sort()).toEqual(['Cryo', 'Electric', 'Heat', 'Nature', 'Physical'])
    expect([...new Set(list.map((c) => c.path))].sort()).toEqual(
      ['Caster', 'Defender', 'Guard', 'Striker', 'Supporter', 'Vanguard'])
  })
  it('the Endministrator has the banner of the appearance that is kept', () => {
    const c = byName('Endministrator')
    expect(c.id).toBe('chr_0002_endminm')
    expect(c.icon).toMatch(/\/Endministrator_icon\.png$/)
    expect([c.art, c.portrait]).toEqual(Array(2).fill('https://endfield.wiki.gg/images/Endministrator_(Male)_Banner.png'))
  })
  it('every picture is on https', () => {
    for (const url of characterImageUrls(list)) expect(url).toMatch(/^https:\/\/endfield\.wiki\.gg\/images\/[\w()]+\.png$/)
  })
  it('throws below 25 operators', () => {
    const few = Object.fromEntries(Object.entries(avatars).slice(0, 24))
    expect(() => parseEfCharacters(few, locs)).toThrow(/22 characters, expected at least 25/)
    expect(() => parseEfCharacters([], {})).toThrow()
  })
})
