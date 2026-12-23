import { describe, expect, it } from 'vitest'
import { characterImageUrls } from '../../../src/main/images'
import { akCharacters } from '../../../src/main/providers/ak/characters'
import { parseAkCharacters } from '../../../src/main/providers/ak/parse-characters'
import { CLASSES, json } from './ak'

const table = json('characters.json') as Record<string, Record<string, unknown>>
const list = parseAkCharacters(table)
const byId = (id: string): (typeof list)[number] | undefined => list.find((c) => c.id === id)

describe('parseAkCharacters', () => {
  it('gives 420 operators without repeated ids or names', () => {
    expect(list).toHaveLength(420)
    expect(new Set(list.map((c) => c.id)).size).toBe(420)
    expect(new Set(list.map((c) => c.name)).size).toBe(420)
    expect(akCharacters.schema.safeParse(list).success).toBe(true)
  })
  it('maps Amiya, with the avatar and the portrait and without an element', () => {
    const images = 'https://raw.githubusercontent.com/yuanyan3060/ArknightsGameResource/main'
    expect(byId('char_002_amiya')).toEqual({
      id: 'char_002_amiya',
      game: 'ak',
      name: 'Amiya',
      rarity: 5,
      path: 'Caster',
      icon: `${images}/avatar/char_002_amiya.png`,
      art: `${images}/portrait/char_002_amiya_1.png`,
      portrait: `${images}/skin/char_002_amiya_1b.png`
    })
  })
  it('has the classes by their English names and rarities from 1 to 6', () => {
    expect([...new Set(list.map((c) => c.path))].sort()).toEqual([...CLASSES].sort())
    expect([...new Set(list.map((c) => c.rarity))].sort()).toEqual([1, 2, 3, 4, 5, 6])
    const wang = list.find((c) => c.name === 'Wang')
    expect([wang?.rarity, wang?.path]).toEqual([6, 'Specialist'])
  })
  it('has the highest rarity first, otherwise the order of the file', () => {
    expect(list.map((c) => c.rarity)).toEqual(list.map((c) => c.rarity).sort((a, b) => b - a))
    const file = Object.keys(table)
    for (let i = 1; i < list.length; i++)
      if (list[i].rarity === list[i - 1].rarity)
        expect(file.indexOf(list[i].id)).toBeGreaterThan(file.indexOf(list[i - 1].id))
  })
  it('leaves out summons, traps and units that cannot be obtained', () => {
    expect(list.every((c) => c.id.startsWith('char_'))).toBe(true)
    expect(byId('char_504_rguard')).toBeUndefined()
    // the operator Shalem stays, the story unit of the same name does not
    expect(list.filter((c) => c.name === 'Shalem').map((c) => c.id)).not.toContain('char_512_aprot')
    expect(list.filter((c) => c.name === 'Shalem')).toHaveLength(1)
  })
  it('keeps one icon, one card and one whole figure per operator', () => {
    const urls = characterImageUrls(list)
    expect(urls).toHaveLength(1260)
    for (const url of urls)
      expect(url).toMatch(/^https:\/\/raw\.githubusercontent\.com\/[\w/.-]+\.png$/)
  })
  it('leaves out an unknown class or rarity', () => {
    const odd = {
      ...table,
      char_002_amiya: { ...table.char_002_amiya, profession: 'JUGGLER', rarity: 'TIER_9' }
    }
    const amiya = parseAkCharacters(odd).find((c) => c.name === 'Amiya')
    expect([amiya?.path, amiya?.rarity]).toEqual([undefined, 0])
  })
  const operators = Object.entries(table).filter(
    ([, v]) => v.isNotObtainable === false && v.profession !== 'TRAP' && v.profession !== 'TOKEN'
  )
  it('throws when fewer than 315 operators are left or the data has another shape', () => {
    expect(() => parseAkCharacters(Object.fromEntries(operators.slice(0, 314)))).toThrow(
      /314 operators/
    )
    expect(parseAkCharacters(Object.fromEntries(operators.slice(0, 315)))).toHaveLength(315)
    expect(() => parseAkCharacters([])).toThrow()
    expect(() => parseAkCharacters(null)).toThrow()
  })
  it.each(['rarity', 'profession'])('throws when most operators lack a known %s', (field) => {
    const damage = (n: number): Record<string, unknown> =>
      Object.fromEntries(
        operators.map(([id, v], i) => [id, i < n ? { ...v, [field]: undefined } : v])
      )
    expect(parseAkCharacters(damage(210))).toHaveLength(420)
    expect(() => parseAkCharacters(damage(211))).toThrow(
      /211 of 420 operators without rarity or class/
    )
  })
  it('does not take an entry without a char_ key, whatever its fields say', () => {
    const { char_002_amiya: amiya, ...rest } = table
    expect(parseAkCharacters({ ...rest, amiya: { ...amiya, id: 'char_002_amiya' } })).toHaveLength(
      419
    )
  })
})
