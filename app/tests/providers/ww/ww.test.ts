import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { parseWwBuild } from '../../../src/main/providers/builds/game8'
import { parseWwCosts, parseWwLevels } from '../../../src/main/providers/costs/ww'
import type { RosterEntry } from '../../../src/main/providers/gachagg'
import { joinResonators } from '../../../src/main/providers/ww/characters'
import { parseWwList } from '../../../src/main/providers/ww/game8-list'
import { parseArticle, parseReveals } from '../../../src/main/providers/ww/official'
import { readReveals, skillsFrom } from '../../../src/main/providers/ww/skills'
import {
  parseWwGachaggTiers,
  parseWwGame8Tier,
  parseWwPocketgamerTier
} from '../../../src/main/providers/ww/tiers'

const file = (name: string): string =>
  readFileSync(join(__dirname, '../../../fixtures/ww', name), 'utf8')
const listed = parseWwList(file('game8-builds.html'), 45)
afterEach(() => void vi.restoreAllMocks())

describe('roster', () => {
  it('Game8 has attribute, weapon and page of everybody', () => {
    expect(listed).toHaveLength(62)
    expect(listed.find((l) => l.name === 'Lily')).toMatchObject({
      rarity: 5,
      element: 'Spectro',
      weapon: 'Pistols'
    })
    expect(listed.find((l) => l.name === 'Lumi')?.rarity).toBe(4)
    expect(listed.every((l) => l.url.startsWith('https://game8.co/games/'))).toBe(true)
  })
  it('a page with too few of them is refused', () => {
    expect(() => parseWwList(file('game8-builds.html'), 63)).toThrow('62 resonators')
  })

  const entry = (name: string, slug = name.toLowerCase()): RosterEntry => ({
    slug,
    name,
    rarity: 5,
    icon: `https://g.test/${slug}-icon.webp`,
    art: `https://g.test/${slug}-card.webp`
  })
  const site = listed
    .filter((l) => !/^(?:Rover|Lily|Anna)/.test(l.name))
    .map((l) => entry(l.name, l.name.toLowerCase().replace(/\W+/g, '-')))

  it('Rover is four resonators with one picture, and the newest ones have their posters', () => {
    const posters = new Map([['lily', ['https://k.test/f.jpg', 'https://k.test/i.jpg']]] as [
      string,
      [string, string]
    ][])
    const all = joinResonators([...site, entry('Rover')], listed, posters)
    expect(all).toHaveLength(62)
    expect(all.filter((c) => c.id.startsWith('rover')).map((c) => [c.id, c.element])).toEqual([
      ['rover-aero', 'Aero'],
      ['rover-electro', 'Electro'],
      ['rover-havoc', 'Havoc'],
      ['rover-spectro', 'Spectro']
    ])
    expect(all.find((c) => c.id === 'rover-aero')?.portrait).toBe('https://g.test/rover-art.webp')
    expect(all.find((c) => c.id === 'lily')).toMatchObject({
      icon: 'https://k.test/i.jpg',
      portrait: 'https://k.test/f.jpg',
      path: 'Pistols'
    })
    // without a poster: the initials
    expect(all.find((c) => c.id === 'anna')?.icon).toBe('initials:Anna')
  })
})

describe('tier lists', () => {
  it('Game8 has a list for each role and for each endgame mode', () => {
    const { modes, sourceUpdated } = parseWwGame8Tier(file('game8-tier.html'))
    expect(modes.map((m) => [m.mode, m.entries.length])).toEqual([
      ['Overall', 62],
      ['Main DPS', 32],
      ['Sub-DPS', 32],
      ['Support', 10],
      ['Tower of Adversity', 62],
      ['Whimpering Wastes', 62]
    ])
    expect(modes[0].tiers).toEqual(['SS', 'S+', 'S', 'A', 'B', 'C'])
    // two columns of one table, each with its own order
    expect(modes[4].entries[0]).toMatchObject({ sourceName: 'Hiyuki', tier: 'SS' })
    expect(modes[5].entries[0]).toMatchObject({ sourceName: 'Shorekeeper', tier: 'SS' })
    expect(sourceUpdated).toBe('2026-12-22T04:07:42.000Z')
  })
  it.each([
    ['gacha.gg', parseWwGachaggTiers, 'gachagg-tier.html', 'C'],
    ['PocketGamer', parseWwPocketgamerTier, 'pocketgamer-tier.html', 'B']
  ])('%s ranks Rover once: the four forms have the same place', (_, parse, name, tier) => {
    const { modes } = parse(file(name))
    expect(modes[0].tiers).toEqual(['S', 'A', 'B', 'C', 'D'])
    expect(
      modes[0].entries.filter((e) => e.sourceName === 'Rover').map((e) => [e.characterId, e.tier])
    ).toEqual(['aero', 'electro', 'havoc', 'spectro'].map((f) => [`rover-${f}`, tier]))
  })
})

describe('builds', () => {
  const build = (id: string): ReturnType<typeof parseWwBuild> =>
    parseWwBuild(file(`game8-${id}.html`), id, `https://game8.co/${id}`)

  it('everything of a build, with the skills by priority and the teams', () => {
    const { variants, fields, teams, summary } = build('lumi')
    expect(variants).toHaveLength(1)
    expect(variants![0].name).toBe('Resonance Skill Sub DPS')
    expect(variants![0].fields!.map((f) => [f.label, f.values.join(', ')])).toEqual([
      ['Weapon', 'Lustrous Razor'],
      ['Alternatives', 'Ages of Harvest, Verdant Summit, Discord'],
      ['Sonata Effect', 'Moonlit Clouds (5-pc)'],
      ['Main Echo', 'Impermanence Heron'],
      ['Echo costs', '4 3 3 1 1'],
      ['4-cost Echo', 'CRIT Rate or CRIT DMG'],
      ['3-cost Echo', 'Electro DMG or Energy Regen'],
      ['1-cost Echo', 'ATK%'],
      ['Substats', 'CRIT Rate = CRIT DMG > Basic Attack DMG Bonus = Energy Regen > ATK% = Flat ATK']
    ])
    expect(fields![0].values[0]).toMatch(/^Forte Circuit > Resonance Liberation/)
    expect(teams[0].members).toEqual(['Hsin', 'Lumi', 'Shorekeeper'])
    expect(summary).toMatch(/^Lumi is a decent sub-DPS/)
  })
  it('a page of the newest kind, with the main stats in the same table', () => {
    const { variants } = build('anna')
    expect(variants!.length).toBeGreaterThan(2)
    for (const v of variants!) expect(v.fields!.map((f) => f.label)).toContain('4-cost Echo')
  })
  it('a form of Rover stays that form in the teams', () => {
    expect(build('rover-aero').teams[0].members).toEqual(['Cartethyia', 'Ciaccona', 'Rover (Aero)'])
  })
})

describe('resources to max', () => {
  it.each(['lumi', 'lily', 'anna', 'rover-aero'])('%s: the ranks and the skills', (id) => {
    const parts = parseWwCosts(file(`game8-${id}.html`))
    expect(parts.map((p) => p.name)).toEqual([
      'Ascension',
      'The five skills',
      'Stat bonuses, first row',
      'Stat bonuses, second row',
      'Inherent Skill 1',
      'Inherent Skill 2'
    ])
    const credits = parts.map((p) => p.items.find((i) => i.name === 'Shell Credit')?.count)
    expect(credits).toEqual([170_000, 1_400_000, 200_000, 400_000, 10_000, 20_000])
  })
  it('an amount that is not the one of the game is refused, and a page without them is empty', () => {
    const page = file('game8-lumi.html')
    expect(() => parseWwCosts(page.replaceAll(/x ?80,000/g, 'x8,000'))).toThrow('other amounts')
    expect(parseWwCosts('<h2>Lumi</h2>')).toEqual([])
  })
  it('the levels come from the files of the game', () => {
    const levels = parseWwLevels(file('levels.json'), file('potions.json'))
    expect(levels.items).toEqual([
      { name: 'Premium Resonance Potion', count: 122 },
      { name: 'Shell Credit', count: 853_300 }
    ])
    expect(() => parseWwLevels('[]', file('potions.json'))).toThrow('no EXP')
  })
})

describe('official site', () => {
  const gif = (n: number): string => `https://k.test/${n}.gif`
  const gifs = (n: number): string[] => Array.from({ length: n }, (_, i) => gif(i))

  it('finds the newest profile of each resonator among the news', () => {
    const article = [
      { articleId: 1, articleTitle: 'Profile Reveal | Dream Weaving — Lily' },
      { articleId: 5, articleTitle: 'Profile Reveal | Dream Weaving — Lily' },
      { articleId: 2, articleTitle: 'Profile Reveal - The Shorekeeper' },
      { articleId: 3, articleTitle: 'Version 3.0 Notice' }
    ]
    expect(parseReveals(JSON.stringify({ article }))).toEqual([
      { id: 5, name: 'Lily' },
      { id: 2, name: 'The Shorekeeper' }
    ])
    expect(() => parseReveals('{"article":[]}')).toThrow('no profiles')
  })
  it('takes the pictures of an article in their order', () => {
    const articleContent = `<p><img src="https://k.test/a.jpg"></p><img src="${gif(1)}"><img src="x">`
    expect(parseArticle(JSON.stringify({ articleContent }))).toEqual([
      'https://k.test/a.jpg',
      gif(1)
    ])
    expect(() => parseArticle('{}')).toThrow('without content')
  })
  it('gives each animation its skill', () => {
    const usual = skillsFrom('Lily', ['https://k.test/a.jpg', ...gifs(6)])
    expect(usual.map((s) => s.name)).toEqual([
      'Normal Attack',
      'Resonance Skill',
      'Resonance Liberation',
      'Forte Circuit',
      'Intro Skill',
      'Outro Skill'
    ])
    // the first ones are poses
    expect(skillsFrom('Jinhsi', gifs(5))).toEqual([
      { name: 'Resonance Liberation', type: '', text: '', clips: [{ url: gif(4) }] }
    ])
    expect(skillsFrom('The Shorekeeper', gifs(7)).at(-1)?.name).toBe('Combat Guide')
    // nobody has read the titles of these: they are not guessed
    expect(skillsFrom('Somebody New', gifs(9)).map((s) => [s.name, s.clips.length])).toEqual([
      ['Skills', 9]
    ])
    expect(skillsFrom('Lily', ['https://k.test/a.jpg'])).toEqual([])
  })
  it('reads an article once a month, and keeps what it had when one fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const day = 24 * 60 * 60 * 1000
    const reveals = [
      { id: 1, name: 'Lily' },
      { id: 2, name: 'Hsin' }
    ]
    const read = vi.fn(async () => gifs(6))
    const first = await readReveals(reveals, [], read, 0)
    expect(first.map((e) => e.name)).toEqual(['Lily', 'Hsin'])
    expect(await readReveals(reveals, first, read, 29 * day)).toEqual(first)
    expect(read).toHaveBeenCalledTimes(2)
    const down = vi.fn(async (id: number) => {
      if (id === 1) throw new Error('down')
      return gifs(6)
    })
    const later = await readReveals(reveals, first, down, 31 * day)
    expect(later[0]).toEqual(first[0])
    expect(later[1].readAt).not.toBe(first[1].readAt)
    await expect(
      readReveals(reveals, [], async () => Promise.reject(new Error('down')), 0)
    ).rejects.toThrow('down')
  })
})
