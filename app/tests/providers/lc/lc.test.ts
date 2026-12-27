import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { lcBuild, parseKeywordTeams } from '../../../src/main/providers/lc/builds'
import { spaced } from '../../../src/main/providers/added'
import { identityNumber, parseLcCharacters } from '../../../src/main/providers/lc/characters'
import { worthReading } from '../../../src/main/providers/lc/farming'
import {
  identityEntry,
  lcSkills,
  parseAnimations,
  parseIdentitySkills,
  parseSkillTexts
} from '../../../src/main/providers/lc/skills'
import { parseLcGachaggTiers, parseLcPocketgamerTier } from '../../../src/main/providers/lc/tiers'
import { lcCosts } from '../../../src/main/providers/costs/lc'
import { categoriesOf, namesWithCategory } from '../../../src/shared/roles'
import { CharacterListSchema, SkillBookSchema, TierListSchema } from '../../../src/shared/schemas'
import { resolveTier } from '../../../src/shared/tiers'
import type { Character } from '../../../src/shared/types'

const { fetchText, fetchJson } = vi.hoisted(() => ({ fetchText: vi.fn(), fetchJson: vi.fn() }))
vi.mock('../../../src/main/http', () => ({ fetchText, fetchJson }))

const fixture = (name: string): string =>
  readFileSync(join(__dirname, '../../../fixtures/lc', name), 'utf8')
const roster = fixture('characters.html')
const tiersPage = fixture('tier-gachagg.html')
const said = JSON.parse(fixture('skill-texts.json')) as {
  skills: unknown[]
  names: unknown[]
  data: unknown[]
}
said.data.push({ name: '', skills: [{ name: 'Filler', kind: 'attack', slot: 'S1' }] })
const nameFile = { dataList: said.names }
const newPage = fixture('identity-new.html')
const index: unknown = JSON.parse(fixture('animations.json'))
const chars = parseLcCharacters([roster])
const by = (id: string): Character => chars.find((c) => c.id === id)!
const faust = by('dawn-office-fixer-faust')
const newest = by('haute-couture-le-noir-b3f-drying-room-yi-sang')
const animations = parseAnimations(index)
/** The real ones of an identity, and something for all the others but the newest. */
const skillFile = {
  dataList: [
    ...said.skills,
    ...[...animations]
      .filter(([, a]) => a.identity !== '10216' && a.identity !== identityNumber(newest))
      .map(([id]) => ({ id: Number(id), levelList: [{ name: 'Filler' }] }))
  ]
}
const texts = parseSkillTexts([skillFile], [nameFile], said.data)

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('identities', () => {
  it('all of them, with the number the other sites know them by', () => {
    expect(chars).toHaveLength(199)
    expect(CharacterListSchema.safeParse(chars).success).toBe(true)
    expect(faust).toMatchObject({ name: 'Dawn Office Fixer Faust', rarity: 3, path: 'Faust' })
    expect(identityNumber(faust)).toBe('10216')
    expect(chars.every(identityNumber)).toBe(true)
    expect(faust.portrait).toMatch(/\/info\/10216\.webp$/)
  })
  it('each has a category, and none is written that does not exist', () => {
    expect([...categoriesOf(chars, []).values()].filter((c) => c.length === 0)).toEqual([])
    const names = new Set(chars.map((c) => c.name))
    expect(namesWithCategory('lc').filter((n) => !names.has(n))).toEqual([])
  })
})

describe('tier lists', () => {
  it('gacha.gg: every identity, without the E.G.O', () => {
    const list = resolveTier(parseLcGachaggTiers(tiersPage), chars, 'lc')
    expect(TierListSchema.safeParse(list).success).toBe(true)
    expect(list.modes.map((m) => [m.mode, m.tiers, m.entries.length])).toEqual([
      ['Overall', ['S', 'A', 'B', 'C', 'D'], 199]
    ])
    expect(list.modes[0].entries.filter((e) => !e.characterId)).toEqual([])
  })
  it('PocketGamer: names written in its own way find their identity', () => {
    const list = resolveTier(parseLcPocketgamerTier(fixture('tier-pocketgamer.html')), chars, 'lc')
    const { tiers, entries } = list.modes[0]
    expect(tiers).toEqual(['S+', 'S', 'A', 'B', 'C'])
    // three that the roster does not have yet, or that are written with another name
    expect(entries.filter((e) => !e.characterId).map((e) => e.sourceName)).toEqual([
      'Tears of the Tarnished Blood Ishmael',
      'Bygone Days Ishmael',
      'Move-in Reg. Gregor'
    ])
    const of = (id: string): string | undefined => entries.find((e) => e.characterId === id)?.tier
    expect(of('wedge-office-rep-outis')).toBe('S+')
    expect(of('the-house-of-spiders-the-pinky-apprentice-sinclair')).toBe('S+')
  })
  it('PocketGamer: a lost section is refused', () => {
    const page = fixture('tier-pocketgamer.html').replace('S+ Tier', 'The best')
    expect(() => parseLcPocketgamerTier(page, new Map())).toThrow('PocketGamer')
  })
})

describe('build', () => {
  const read = (
    pages: Record<string, string>,
    saved?: Awaited<ReturnType<typeof lcBuild>>
  ): ReturnType<typeof lcBuild> =>
    lcBuild(
      fixture('identity-words.html'),
      faust,
      'https://u.test',
      async (url) => {
        const page = Object.entries(pages).find(([part]) => url.includes(part))?.[1]
        if (page === undefined) throw new Error('down')
        return page
      },
      saved
    )
  const whole = { 'tier-list': tiersPage, '/identities/10216': fixture('tips.html') }
  const values = (b: Awaited<ReturnType<typeof lcBuild>>, label: string): string[] =>
    b.variants[0].fields?.find((f) => f.label === label)?.values ?? []

  it('what it does, how to use it and the best team of its keyword', async () => {
    const b = await read(whole)
    expect(b.source).toBe('Limbus Company Tools')
    expect(b.sourceUrl).toBe('https://limbus.eldritchtools.com/identities/10216')
    expect(values(b, 'Usage tips')).toHaveLength(4)
    // the drawing of an effect is read as its name
    expect(values(b, 'Usage tips')[0]).toContain('gains Fire Butterfly Coffin with skill uses')
    expect(values(b, 'Good to know')).toHaveLength(2)
    expect(values(b, 'Traits')).toContain('Dawn Office')
    expect(b.summary).toBeTruthy()
    expect(b.teams.map((t) => t.name)).toContain(`Best ${faust.element} team`)
  })
  it('without the tips the button goes to gacha.gg, and what was saved stays', async () => {
    const alone = await read({ 'tier-list': tiersPage })
    expect([alone.source, alone.sourceUrl]).toEqual(['gacha.gg', 'https://u.test'])
    expect(values(alone, 'Usage tips')).toEqual([])
    const kept = await read({}, await read(whole))
    expect(values(kept, 'Usage tips')).toHaveLength(4)
    expect(kept.teams.length).toBeGreaterThan(0)
  })
  it('a page that says nothing is no build', async () => {
    const empty = '<html><body><main><p>Nothing yet</p></main></body></html>'
    await expect(
      lcBuild(empty, faust, 'u', () => Promise.reject(new Error('down')), undefined)
    ).rejects.toMatchObject({ name: 'NoBuildError' })
  })
  it('a team for each keyword, of identities that exist', () => {
    const teams = parseKeywordTeams(tiersPage)
    expect(teams.map((t) => t.keyword)).toEqual(
      expect.arrayContaining(['Burn', 'Bleed', 'Tremor', 'Rupture', 'Sinking', 'Poise', 'Charge'])
    )
    const names = new Set(chars.map((c) => c.name))
    expect(teams.flatMap((t) => t.members).filter((n) => !names.has(n))).toEqual([])
  })
})

describe('skills', () => {
  it('each with its animation, its text and its page', () => {
    const entry = identityEntry(faust, animations, texts)!
    expect(entry.skills.map((s) => s.name)).toContain('Eject')
    const first = entry.skills[0]
    expect(first.type).toMatch(/Skill 1/)
    expect(first).toMatchObject({
      name: 'Flash of Sunup',
      type: 'Skill 1, Pride, Slash',
      icon: 'https://www.gacha.gg/img/limbus-company/dm/skill/f/1021601_indigo.webp'
    })
    expect(first.text).toContain('Coin 1: [On Hit] Inflict 2 Burn and +1 Burn Count')
    expect(first.text).not.toMatch(/style|WhenUse|Combustion/)
    expect(first.url).toBe(
      'https://saigo-no-dante.com/en/motion/skills/watch?skill=id10216~1021601'
    )
    expect(first.clips[0].url).toMatch(/^https:\/\/assets\.saigo-no-dante\.com\/.+\/layers\.json$/)
    expect(animations.size).toBeGreaterThan(900)
  })
  it('of the newest identities the texts are those of gacha.gg', () => {
    const found = parseIdentitySkills(newPage)
    const entry = identityEntry(newest, animations, new Map([...texts, ...found]))!
    expect(entry.skills.length).toBeGreaterThanOrEqual(3)
    for (const s of entry.skills) {
      expect(s.type).not.toBe('')
      expect(s.name).not.toMatch(/<|^Skill \d+$/)
    }
  })
  it('an address that leaves the site, or an incomplete list, is not used', () => {
    const list = index as { slug: string; meta: string }[]
    const bad = list.map((x) => ({ ...x, meta: `../${x.meta}` }))
    expect(() => parseAnimations(bad)).toThrow('format changed?')
    expect(() => parseSkillTexts([{}], [], [])).toThrow('format changed?')
  })
  it('pages of gacha.gg are read once: then what was saved is enough', async () => {
    fetchJson.mockImplementation(async (url: string) => {
      if (url.endsWith('/index.json')) return index
      if (url.endsWith('/identities.json')) return said.data
      if (url.endsWith('/Skills.json')) return skillFile
      if (url.endsWith('/BattleKeywords.json')) return nameFile
      if (/BattleKeywords-/.test(url)) throw new Error('down')
      return { dataList: [] }
    })
    fetchText.mockImplementation(async (url: string) => {
      if (url.endsWith(newest.id)) return newPage
      if (/\/characters\/[^/?]+$/.test(url)) throw new Error('down')
      return roster
    })
    const known = new Map<string, string>()
    const first = await lcSkills.fetch(known, undefined, async () => undefined)
    expect(SkillBookSchema.safeParse(first).success).toBe(true)
    expect(first.entries).toHaveLength(199)
    const asked = (): string[] =>
      fetchText.mock.calls.map(([u]) => String(u)).filter((u) => u.endsWith(newest.id))
    expect(asked()).toHaveLength(1)
    fetchText.mockClear()
    const second = await lcSkills.fetch(known, undefined, async () => first)
    expect(asked()).toEqual([])
    const of = (book: typeof first): unknown => book.entries.find((e) => e.character === newest.id)
    expect(of(second)).toEqual(of(first))
  })
})

describe('costs', () => {
  it('levels and Upties by rarity', () => {
    const [one, , three] = [1, 2, 3].map(lcCosts)
    expect(three.goal).toBe('level 65, Uptie 4')
    expect(three.parts.flatMap((p) => p.items)).toEqual([
      { name: 'Identity EXP', count: 300_589 },
      { name: 'Thread', count: 250 },
      { name: 'Egoshards', count: 50 }
    ])
    expect(one.parts[1].items[0].count).toBe(50)
  })
})

it('of the guides, what says nothing is left out', () => {
  const at = (
    title: string,
    level: 2 | 3,
    list?: string[]
  ): Parameters<typeof worthReading>[0][0] => ({ title, level, text: '', list }) as never
  const kept = worthReading([
    at('Mirror Dungeon', 2, ['Sanity gained: +10', 'Pick a gift']),
    at('Theme packs', 3, ['The B.E.']),
    at('Grace of Stars', 2),
    at('Star 1', 3, ['3']),
    at('Railway', 2)
  ])
  expect(kept.map((s) => s.title)).toEqual(['Mirror Dungeon', 'Grace of Stars', 'Railway'])
  expect(kept[0].list).toEqual(['Pick a gift'])
})

it('only the numbers that count the lines of a list are taken away', () => {
  const lines = (...n: number[]): string =>
    `<ul>${n.map((x) => `<li><b>${x}</b></li>`).join('')}</ul>`
  expect(spaced(lines(1, 2, 3))).not.toMatch(/\d/)
  expect(spaced(lines(0, 15, 30)).match(/\d+/g)).toEqual(['0', '15', '30'])
})
