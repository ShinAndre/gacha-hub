import { describe, expect, it, vi } from 'vitest'
import { characterImageUrls } from '../../../src/main/images'
import { efCharacters, parseEfCharacters } from '../../../src/main/providers/ef/characters'
import { json } from './ef'

const avatars = json('avatars.json') as Record<string, Record<string, unknown>>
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
      portrait:
        'https://endfield.wiki.gg/images/thumb/Last_Rite_Splash_Art.png/1024px-Last_Rite_Splash_Art.png'
    })
  })
  it('uses the names shown in the game for elements and classes', () => {
    expect([...new Set(list.map((c) => c.element))].sort()).toEqual([
      'Cryo',
      'Electric',
      'Heat',
      'Nature',
      'Physical'
    ])
    expect([...new Set(list.map((c) => c.path))].sort()).toEqual([
      'Caster',
      'Defender',
      'Guard',
      'Striker',
      'Supporter',
      'Vanguard'
    ])
  })
  it('the Endministrator has the pictures of the appearance that is kept', () => {
    const c = byName('Endministrator')
    expect(c.id).toBe('chr_0002_endminm')
    expect(c.icon).toMatch(/\/Endministrator_icon\.png$/)
    expect(c.art).toMatch(/\/Endministrator_\(Male\)_Banner\.png$/)
    expect(c.portrait).toMatch(/\/1024px-Endministrator_\(Male\)_Splash_Art\.png$/)
  })
  it('every picture is on https', () => {
    for (const url of characterImageUrls(list))
      expect(url).toMatch(/^https:\/\/endfield\.wiki\.gg\/images\/[\w()/.-]+\.png$/)
  })
  it.each(['Element', 'Profession', 'Rarity', 'StrId', 'NameHash'])(
    'throws when %s is renamed',
    (field) => {
      const renamed = Object.fromEntries(
        Object.entries(avatars).map(([id, { [field]: value, ...rest }]) => [
          id,
          { ...rest, [`${field}2`]: value }
        ])
      )
      expect(() => parseEfCharacters(renamed, locs)).toThrow(/Enka/)
    }
  )
  it('skips an operator without its own id and allows a few unknown values', () => {
    const noId = { ...avatars['4'], StrId: undefined }
    const odd = { ...avatars['6'], Element: 'Void', Profession: 'BARD', Rarity: 9 }
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const some = parseEfCharacters({ ...avatars, '4': noId, '6': odd }, locs)
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('Arclight'))
    warn.mockRestore()
    expect(some.map((c) => c.name)).not.toContain('Arclight')
    expect(some.map((c) => c.id)).not.toContain('4')
    const ember = some.find((c) => c.name === 'Ember')!
    expect([ember.element, ember.path, ember.rarity]).toEqual([undefined, undefined, 0])
  })
  it('throws below 27 operators', () => {
    const few = Object.fromEntries(Object.entries(avatars).slice(0, 28))
    expect(() => parseEfCharacters(few, locs)).toThrow(/26 characters, expected at least 27/)
    expect(() => parseEfCharacters([], {})).toThrow()
  })
})
