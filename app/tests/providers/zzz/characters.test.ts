import { describe, expect, it } from 'vitest'
import { characterImageUrls } from '../../../src/main/images'
import { parseZzzCharacters, zzzCharacters } from '../../../src/main/providers/zzz/characters'
import { json } from './zzz'

const avatars = json('avatars.json') as Record<string, Record<string, unknown>>
const locs = json('locs.json')
const list = parseZzzCharacters(avatars, locs)
const byName = (name: string): (typeof list)[number] => list.find((c) => c.name === name)!

describe('parseZzzCharacters', () => {
  it('gives 65 agents without repeated ids or names', () => {
    expect(list).toHaveLength(65)
    expect(new Set(list.map((c) => c.id)).size).toBe(65)
    expect(new Set(list.map((c) => c.name)).size).toBe(65)
    expect(zzzCharacters.schema.safeParse(list).success).toBe(true)
  })
  it('maps Ellen, with the round icon and the full picture', () => {
    expect(byName('Ellen')).toEqual({
      id: '1191',
      game: 'zzz',
      name: 'Ellen',
      rarity: 5,
      element: 'Ice',
      path: 'Attack',
      icon: 'https://enka.network/ui/zzz/IconRoleCircle21.png',
      art: 'https://enka.network/ui/zzz/IconRole21.png',
      portrait: 'https://enka.network/ui/zzz/IconRole21.png'
    })
  })
  it('an A-rank agent has one star less than an S-rank one', () =>
    expect(byName('Anby').rarity).toBe(4))
  it('uses the names shown in the game for elements and specialties', () => {
    expect([...new Set(list.map((c) => c.element))].sort()).toEqual([
      'Electric',
      'Ether',
      'Fire',
      'Ice',
      'Lumiflux',
      'Physical',
      'Wind'
    ])
    expect([...new Set(list.map((c) => c.path))].sort()).toEqual([
      'Anomaly',
      'Armorer',
      'Attack',
      'Defense',
      'Rupture',
      'Stun',
      'Support'
    ])
  })
  it('agents with a special attribute get the base one', () => {
    expect(
      ['Miyabi', 'Yixuan', 'Ye Shunguang', 'Sunbringer'].map((n) => byName(n).element)
    ).toEqual(['Ice', 'Ether', 'Physical', 'Fire'])
  })
  it('every picture is on https', () => {
    for (const url of characterImageUrls(list))
      expect(url).toMatch(/^https:\/\/enka\.network\/ui\/zzz\/\w+\.png$/)
  })
  it('leaves out an unknown element, role or rarity, and an agent without a name', () => {
    const extra = {
      ...avatars['1191'],
      ElementTypes: ['Plasma'],
      ProfessionType: 'Juggler',
      Rarity: 9
    }
    const c = parseZzzCharacters(
      { ...avatars, '1191': extra, '9999': { ...extra, Name: 'Avatar_No_Text' } },
      locs
    )
    expect(c).toHaveLength(65)
    const ellen = c.find((x) => x.id === '1191')!
    expect([ellen.element, ellen.path, ellen.rarity]).toEqual([undefined, undefined, 0])
  })
  it.each(['ElementTypes', 'ProfessionType', 'Rarity', 'Name', 'Image'])(
    'throws when %s is renamed',
    (field) => {
      const renamed = Object.fromEntries(
        Object.entries(avatars).map(([id, { [field]: value, ...rest }]) => [
          id,
          { ...rest, [`${field}2`]: value }
        ])
      )
      expect(() => parseZzzCharacters(renamed, locs)).toThrow(/Enka/)
    }
  )
  it('throws when fewer than 49 agents are left or the data has another shape', () => {
    const few = Object.fromEntries(Object.entries(avatars).slice(0, 48))
    expect(() => parseZzzCharacters(few, locs)).toThrow(/48 characters/)
    expect(() => parseZzzCharacters(avatars, { en: {} })).toThrow()
    expect(() => parseZzzCharacters(null, null)).toThrow()
  })
})
