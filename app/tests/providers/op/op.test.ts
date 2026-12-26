import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { forgetPages } from '../../../src/main/providers/added/pages'
import { spaced } from '../../../src/main/providers/added'
import { readArticle } from '../../../src/main/providers/farming/article'
import { heroPage, opBuild } from '../../../src/main/providers/op/builds'
import { toHeroes } from '../../../src/main/providers/op/characters'
import { parseOpCodes } from '../../../src/main/providers/op/codes'
import { readOp, type Hero, type Review } from '../../../src/main/providers/op/data'
import { withHeadings } from '../../../src/main/providers/op/farming'
import { OpSkillsSchema, toOpBook } from '../../../src/main/providers/op/skills'
import { parseOpGachaggTiers, toOpTiers } from '../../../src/main/providers/op/tiers'
import { plainWords } from '../../../src/main/providers/op/words'
import type { Build, Character } from '../../../src/shared/types'

const fixture = (name: string): string =>
  readFileSync(join(import.meta.dirname, '../../../fixtures/op', name), 'utf8')
/** What five heroes have in the files of Outerpedia. */
const data = JSON.parse(fixture('data.json')) as Record<string, unknown>
const FILES: Record<string, string> = {
  'generated/characters': 'heroes',
  'generated/characters-slug-to-id': 'slugs',
  'curated/characters': 'reviews',
  'curated/gear-reco': 'gear',
  'curated/gear-presets': 'presets',
  'curated/equipment': 'ranks',
  'generated/equipment/weapon': 'weapons',
  'generated/equipment/accessory': 'accessories',
  'generated/equipment/talisman': 'talismans',
  'generated/equipment/sets': 'sets',
  'generated/equipment/ee': 'exclusive',
  'generated/glossaries': 'words'
}
const getText = async (url: string): Promise<string> =>
  JSON.stringify(data[FILES[/HEAD\/data\/(.+)\.json$/.exec(url)![1]]])
const read = async (): Promise<
  [Record<string, Hero>, Record<string, string>, Record<string, Review>]
> => [
  await readOp('heroes', getText),
  await readOp('slugs', getText),
  await readOp('reviews', getText)
]

/** The lists refuse few heroes: more of them, all like Valentine. */
const crowd = async (): ReturnType<typeof read> => {
  const [heroes, slugs, reviews] = await read()
  const more = Array.from({ length: 100 }, (_, i) => `9${i}`)
  const like = <T>(what: (n: string) => T): Record<string, T> =>
    Object.fromEntries(more.map((n) => [n, what(n)]))
  return [
    { ...heroes, ...like((n) => ({ ...heroes['2000012'], name: `Hero ${n}` })) },
    { ...slugs, ...Object.fromEntries(more.map((n) => [`hero-${n}`, n])) },
    { ...reviews, ...like(() => reviews['2000012']) }
  ]
}

beforeEach(forgetPages)
afterEach(forgetPages)

describe('heroes of Outerpedia', () => {
  it('each version has a name of its own', async () => {
    const list = toHeroes(...(await crowd()))
    const of = (id: string): Character | undefined => list.find((c) => c.id === id)
    expect(of('valentine')).toEqual({
      id: 'valentine',
      game: 'op',
      name: 'Valentine',
      rarity: 3,
      element: 'Fire',
      path: 'Ranger',
      role: 'Support',
      icon: 'https://img.outerpedia.com/images/characters/faceicon/FI_2000012.png',
      art: 'https://img.outerpedia.com/images/characters/full/IMG_2000012.webp',
      portrait: 'https://img.outerpedia.com/images/characters/full/IMG_2000012.webp'
    })
    expect(of('stella')?.name).toBe('Stella')
    expect(of('demiurge-stella')?.name).toBe('Demiurge Stella')
    expect(of('core-fusion-epsilon')?.name).toBe('Core Fusion Epsilon')
    expect(of('monad-eva')?.name).toBe('Monad Eva')
  })
  it('who holds out is a tank when its class defends', async () => {
    const [heroes, slugs, reviews] = await crowd()
    heroes['90'] = { ...heroes['90'], class: 'defender' }
    reviews['90'] = { ...reviews['90'], role: 'sustain' }
    reviews['91'] = { ...reviews['91'], role: 'sustain' }
    const list = toHeroes(heroes, slugs, reviews)
    expect(list.find((c) => c.id === 'hero-90')?.role).toBe('Tank')
    expect(list.find((c) => c.id === 'hero-91')?.role).toBe('Sustain')
  })
  it('almost nobody, or a file made another way, is refused', async () => {
    await expect(async () => toHeroes(...(await read()))).rejects.toThrow('format changed')
    forgetPages()
    await expect(readOp('heroes', async () => '{"1":{"name":"A"}}')).rejects.toThrow(
      'generated/characters cannot be read'
    )
  })
})

describe('tier lists of OUTERPLANE', () => {
  it('one for PvE and one for PvP, best first', async () => {
    const { modes } = toOpTiers(...(await crowd()))
    expect(modes.map((m) => [m.mode, m.tiers])).toEqual([
      ['PvE', ['S', 'A']],
      ['PvP', ['S', 'A', 'B']]
    ])
    expect(modes[0].entries[0]).toEqual({
      characterId: 'valentine',
      sourceName: 'Valentine',
      tier: 'S'
    })
    expect(modes[1].entries.find((e) => e.characterId === 'stella')?.tier).toBe('B')
  })
  it('a tier nobody knows, or a short list, is refused', async () => {
    const [heroes, slugs, reviews] = await crowd()
    reviews['90'] = { ...reviews['90'], rank: 'Z' }
    expect(() => toOpTiers(heroes, slugs, reviews)).toThrow('tier "Z"')
    await expect(async () => toOpTiers(...(await read()))).rejects.toThrow('expected at least 99')
  })
  it('an empty page of gacha.gg is refused', () =>
    expect(() => parseOpGachaggTiers('<html><body></body></html>')).toThrow())
})

describe('builds of Outerpedia', () => {
  const build = (id: string): Promise<Build> =>
    opBuild('<html></html>', { id } as Character, getText)
  const fields = (list: Build['fields']): Record<string, string[]> =>
    Object.fromEntries((list ?? []).map((f) => [f.label, f.values]))
  it('name the pieces, also those of a preset', async () => {
    const b = await build('valentine')
    expect(b).toMatchObject({ characterId: 'valentine', sourceUrl: heroPage('valentine') })
    expect(b.variants!.map((v) => v.name)).toEqual(['Speed'])
    expect(fields(b.variants![0].fields)).toEqual({
      Weapon: ['Rampaging Caracal (ATK%)'],
      Accessory: ['Combination Simulator (Speed)', 'Absolute Music (Speed)'],
      'Armor sets': ['Speed Set ×4'],
      Talisman: ["Sage's Charm", "Rogue's Charm", "Executioner's Charm"],
      Substats: ['Speed > ATK > Crit Chance > Crit Damage > DMG UP%'],
      Notes: [
        'Critical Hit chance up to 50%',
        'Combination Simulator for PvP',
        'Absolute Music for PvE'
      ]
    })
    expect(fields(b.fields)).toMatchObject({
      // the numbers of the source are places: 1 comes first
      'Skill priority': ['Second skill > Ultimate > First skill'],
      'Exclusive Equipment': ['Jackpot: rank S, S at +10'],
      Strengths: [
        'Easy to build',
        "Buffing allies' damage with Increased Crit Hit Chance and Increased Critical Damage"
      ]
    })
  })
  it('tell the heroes that go with this one', async () => {
    const { fields: list } = await build('demiurge-stella')
    expect(fields(list)['Works well with']).toEqual([
      'Monad Eva: Dual Attack and Gain Action Points to use her expensive Burst skills'
    ])
  })
  it('two sets together are one choice', async () => {
    const { variants } = await build('monad-eva')
    expect(fields(variants![1].fields)['Armor sets'][0]).toMatch(/ Set ×2 \+ .+ Set ×2$/)
  })
  it('leave no mark in the words, whatever the lists do not have', () => {
    const none = { effects: {}, effectByKey: { buff: {}, debuff: {} } }
    expect(
      plainWords('{D/BT_EXTRA_TURN} {SK/Alice|S2} {EE/Aer} {AS/Speed} {S/CHC} {I-W/Hammer}', none)
    ).toBe("Extra Turn Alice's second skill Aer's Exclusive Equipment Speed Set Crit Chance Hammer")
  })
  it('a hero that is not there is an error', async () =>
    await expect(build('nobody')).rejects.toThrow('no hero "nobody"'))
})

describe('skills of Outerpedia', () => {
  it('have their numbers at the highest level, the bursts and the official video', async () => {
    const [heroes, slugs, reviews] = await read()
    const book = toOpBook(heroes, slugs, reviews, OpSkillsSchema.parse(data.skills))
    const { skills, videos } = book.find((e) => e.character === 'valentine')!
    expect(skills.map((s) => [s.name, s.type])).toEqual([
      ['Trigger Happy', 'First skill'],
      ['Lucky or Die', 'Second skill'],
      ['My Bloody Valentine', 'Ultimate'],
      ['Chain Passive', 'Chain Passive']
    ])
    expect(skills[0].text).toContain('by 20%, then grants increased Speed for 1 turn(s).')
    expect(skills[0].text).toContain('\nBurst 3 (160 AP): Activates Dual Attack with 2 allies')
    expect(skills[2].text).toMatch(/\nCooldown: 4 turns\.$/)
    expect(videos).toEqual([{ id: 'U3aSzg_kYxo', by: 'OUTERPLANE', official: true }])
    const fused = book.find((e) => e.character === 'core-fusion-epsilon')!
    expect(fused.skills.at(-1)?.type).toBe('Core Fusion')
    expect(fused.videos).toBeUndefined()
    for (const { text } of [...skills, ...fused.skills]) expect(text).not.toMatch(/Buff_|<|\\n/)
  })
})

describe('codes of Outerpedia', () => {
  const html = fixture('coupons.html')
  it('work from their first day to the end of the last one', () => {
    const { active, expired } = parseOpCodes(html, Date.parse('2026-12-26T12:00:00Z'))
    expect(active[0]).toEqual({
      code: '2026SANTAGIFT',
      rewards: 'Transistone (Individual) ×10',
      expires: '2027-01-01T23:59:59.000Z'
    })
    expect(active.find((c) => c.code === 'DEVLETTER2026')?.rewards).toBe(
      'Transistone (Individual) ×10, Free Ether ×1500'
    )
    expect(active.map((c) => c.code)).toContain('GGASGIFT')
    expect(expired).not.toContain('GGASGIFT')
    expect(parseOpCodes(html, Date.parse('2026-12-27T01:00:00Z')).expired).toContain('GGASGIFT')
    // before it was given out
    const early = parseOpCodes(html, Date.parse('2026-12-20T00:00:00Z'))
    expect([...early.active.map((c) => c.code), ...early.expired]).not.toContain('2026SANTAGIFT')
  })
  it('a page without them is refused', () =>
    expect(() => parseOpCodes('<html><body><main></main></body></html>')).toThrow())
})

describe('guides of Outerpedia', () => {
  const read = (name: string, title: string): ReturnType<typeof readArticle> =>
    readArticle('Outerpedia', spaced(withHeadings(fixture(name), title)), 'main article')
  it('have headings, and each stage with what it costs and gives', () => {
    const sections = read('daily-stamina.html', 'Stamina')
    expect(sections.map((s) => s.title)).toEqual([
      'Daily Sweep',
      'Terminus Isle',
      'Irregular Bosses',
      'Tower Floors'
    ])
    expect(sections[0].list?.[0]).toMatch(
      /^Special Request: Identification \(Stage 13\): 480 Stamina\/day \(16\/run\)\. Special Gear/
    )
    expect(sections[1].text).toContain('30 Stamina/day')
  })
  it('one without headings has its title, and each hero of a table once', () => {
    const [section] = read('free-heroes.html', 'Free heroes')
    expect(section.title).toBe('Free heroes')
    expect(section.tables![0].rows[0].slice(0, 2)).toEqual(['Start Dash', 'Ame, Rin, Rey, Vlada'])
  })
})
