import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, describe, it, vi } from 'vitest'
import { toFgoBuild } from '../../../src/main/providers/fgo/builds'
import { NoBuildError } from '../../../src/main/providers/builds/shared'
import { toServants } from '../../../src/main/providers/fgo/characters'
import {
  parseRanked,
  parseServants,
  servantNames,
  type Servant
} from '../../../src/main/providers/fgo/data'
import { bestQuests, parseMaterials, readMaterials } from '../../../src/main/providers/fgo/farming'
import { objectsOf, toFgoBook } from '../../../src/main/providers/fgo/skills'
import { parseFgoGachaggTiers, toFgoTiers } from '../../../src/main/providers/fgo/tiers'
import { parseFgoCosts } from '../../../src/main/providers/costs/fgo'

const fixture = (name: string): string =>
  readFileSync(join(import.meta.dirname, '../../../fixtures/fgo', name), 'utf8')
const few = parseServants(fixture('servants.json'))
/** The lists refuse few Servants: more of them, all like Arash. */
const crowd = (): Servant[] => {
  const arash = few.find((s) => s.collectionNo === 16)!
  return [
    ...few,
    ...Array.from({ length: 420 }, (_, i) => ({
      ...arash,
      collectionNo: 1000 + i,
      name: `Servant ${i}`
    }))
  ]
}
/** A page of GamePress with these data. */
const page = (...parts: unknown[]): string =>
  `<html><body><script>window.__remixContext = ${JSON.stringify({
    state: { loaderData: { root: { user: null }, ...parts } }
  })};</script></body></html>`

/** The tier list of gacha.gg, everybody in the same tier. */
const gachagg = (names: string[]): string =>
  `<html><body><main><h2>Tier list</h2><section><h3>S</h3><ul>${names
    .map((n) => `<li><span title="${n}">${n}</span></li>`)
    .join('')}</ul></section></main></body></html>`

const doc = (number: number, card: string, target: string): unknown => ({
  slug: `slug-${number}`,
  np_target_type: target,
  np_card_type: { name: card },
  icon: { id: `${String(number).padStart(3, '0')}_Name_Icon` }
})
const TIER_KEYS = ['exTier', 'exMinusTier', 'aPlusTier', 'aTier', 'bPlusTier', 'bTier']
const LOW_KEYS = ['cPlusTier', 'cTier', 'dPlusTier', 'dTier', 'eTier']
const tierPage = (docs: Record<string, unknown[]>): string =>
  page(Object.fromEntries([...TIER_KEYS, ...LOW_KEYS].map((k) => [k, { docs: docs[k] ?? [] }])))
const ranked = parseRanked(
  tierPage({
    exTier: [doc(284, 'Arts', 'support')],
    exMinusTier: [doc(16, 'Buster', 'aoe')],
    cTier: [
      doc(2, 'Buster', 'st'),
      ...Array.from({ length: 420 }, (_, i) => doc(1000 + i, 'Quick', 'st'))
    ]
  })
)

describe('Servants of Atlas Academy', () => {
  it('leaves out who cannot be summoned, and gives everybody a name of its own', () => {
    expect(few.map((s) => s.collectionNo)).toEqual([2, 16, 38, 284, 424, 425])
    const names = servantNames(few)
    expect(names.get(2)).toBe('Altria Pendragon')
    expect(names.get(424)).toBe('Kishinami Hakuno (Male)')
    expect(names.get(425)).toBe('Kishinami Hakuno (Female)')
    const lancer = { ...few[0], collectionNo: 119, className: 'lancer' }
    const alterEgo = { ...few[0], collectionNo: 500, className: 'alterEgo' }
    expect([...servantNames([few[0], lancer, alterEgo]).values()]).toEqual([
      'Altria Pendragon',
      'Altria Pendragon (Lancer)',
      'Altria Pendragon (Alter Ego)'
    ])
    expect(servantNames([{ ...few[0], name: '"First Hassan"' }]).get(2)).toBe('First Hassan')
  })
  it('takes the card and the role from GamePress, and does without it', () => {
    const list = toServants(crowd(), ranked)
    const { looks, ...caster } = list.find((c) => c.id === '284')!
    expect(looks).toHaveLength(4)
    expect(caster).toEqual({
      id: '284',
      game: 'fgo',
      name: 'Altria Caster',
      rarity: 5,
      element: 'Arts',
      path: 'Caster',
      role: 'Support',
      icon: 'https://static.atlasacademy.io/NA/Faces/f_5045000.png',
      art: 'https://static.atlasacademy.io/NA/NarrowFigure/504500/504500@0.png',
      portrait: 'https://static.atlasacademy.io/NA/CharaGraph/504500/504500a@1.png'
    })
    expect(list.find((c) => c.id === '16')?.role).toBe('DPS on all enemies')
    const alone = toServants(crowd(), []).find((c) => c.id === '284')
    expect(alone?.element).toBeUndefined()
    expect(alone?.role).toBeUndefined()
    expect(() => toServants(few, ranked)).toThrow(/6 Servants/)
  })
  it('has the four Ascensions and the costumes, without what has no name', () => {
    const { looks, art, portrait } = toServants(crowd(), ranked).find((c) => c.id === '2')!
    expect(looks!.map((l) => l.name)).toEqual([
      'Ascension 1',
      'Ascension 2',
      'Ascension 3',
      'Ascension 4',
      'Invisible Air'
    ])
    expect(looks![0]).toMatchObject({ picture: portrait, small: art })
    const at = 'https://static.atlasacademy.io/NA'
    expect(looks![3]).toMatchObject({
      picture: `${at}/CharaGraph/100100/100100b@2.png`,
      small: `${at}/NarrowFigure/100100/100100_2@0.png`
    })
    expect(looks![4].picture).toBe(`${at}/CharaGraph/100130/100130a.png`)
  })
  it('says so when the format changes', () => {
    expect(() => parseServants('[{"id":1}]')).toThrow(/format changed/)
    expect(() => parseRanked(page({ other: 1 }))).toThrow(/no tier list in the page/)
    expect(() => parseRanked('<html><body></body></html>')).toThrow(/no data in the page/)
  })
})

describe('tier lists', () => {
  it('of GamePress, by number', () => {
    const { entries } = toFgoTiers(crowd(), ranked).modes[0]
    expect(entries.slice(0, 3)).toMatchObject([
      { characterId: '284', sourceName: 'Altria Caster', tier: 'EX' },
      { characterId: '16', sourceName: 'Arash', tier: 'EX-' },
      { characterId: '2', sourceName: 'Altria Pendragon', tier: 'C' }
    ])
    expect(() => toFgoTiers(few, ranked)).toThrow()
  })
  it('of gacha.gg, without who is only on the Japanese server', () => {
    const names = ['Altria Caster', 'Kotomine Kirei', 'Solomon']
    const list = parseFgoGachaggTiers(gachagg([...names, ...crowd().map((s) => s.name)]), crowd())
    const found = list.modes[0].entries.map((e) => e.sourceName)
    expect(found).toContain('Altria Caster')
    // a name the game does not use
    expect(found).toContain('Kotomine Kirei')
    expect(found).not.toContain('Solomon')
  })
})

describe('builds of GamePress', () => {
  const servant = {
    library_id: 16,
    damage_rating: 5,
    np_gain_rating: 0,
    summon_availability: { name: 'Permanent' },
    recommended_ces: [{ name: 'Kaleidoscope' }, null, { name: 'Kaleidoscope' }],
    writeup_tier_list_explanation: '<p>The best <b>farmer</b>.</p><p>Always useful.</p>',
    writeup_strengths: '<h3>Stella</h3><p>One of the strongest.</p><h3>Cheap</h3>',
    writeup_weaknesses: '<p>He dies.</p>',
    writeup_gameplay_tips: null,
    writeup_recommended_ces: '',
    writeup_skill_level_recommendation: [
      { level_up_skill: { name: 'Toughness EX' }, level_up_importance: { name: 'Low' } },
      { level_up_skill: { name: 'Arrow Construction A' }, level_up_importance: { name: 'Highest' } }
    ]
  }
  it('says what to equip, what to raise and why', () => {
    const build = toFgoBuild(page({ servant }), '16', 'https://x/')
    expect(build.variants?.[0].fields).toEqual([
      { label: 'Craft Essences', values: ['Kaleidoscope'] },
      {
        label: 'Skills to raise first',
        values: ['Arrow Construction A (highest priority)', 'Toughness EX (low priority)']
      }
    ])
    expect(build.fields).toEqual([
      { label: 'Strengths', values: ['Stella: One of the strongest.', 'Cheap'] },
      { label: 'Weaknesses', values: ['He dies.'] },
      { label: 'Ratings', values: ['Damage: 5 of 5'] },
      { label: 'How to get', values: ['Permanent'] }
    ])
    expect(build.summary).toBe('The best farmer. Always useful.')
  })
  it('refuses the page of somebody else, and one with nothing written', () => {
    expect(() => toFgoBuild(page({ servant }), '17', 'https://x/')).toThrow(/Servant 16, not 17/)
    expect(() => toFgoBuild(page({ servant: { library_id: 16 } }), '16', 'https://x/')).toThrow(
      NoBuildError
    )
  })
})

describe('skills of Atlas Academy', () => {
  const bytes = (text: string): Uint8Array => new TextEncoder().encode(text)
  it('reads the objects of a list one at a time', () => {
    const list = [{ a: 'a } and a " and a \\' }, { b: { c: [{ d: 'é' }] } }]
    expect([...objectsOf(bytes(JSON.stringify(list, null, 1)))]).toEqual(list)
    expect([...objectsOf(bytes('[]'))]).toEqual([])
    expect(() => [...objectsOf(bytes('[{"a":1},{"b":'))]).toThrow(/no end/)
  })
  it('has the last upgrade of each skill, with its numbers', async () => {
    const own = few.filter((s) => [2, 16].includes(s.collectionNo))
    const [altria, arash] = await toFgoBook(own, bytes(fixture('full.json')))
    const text = (of: typeof altria, name: string): string | undefined =>
      of.skills.find((s) => s.name === name)?.text
    expect(altria.character).toBe('2')
    expect(altria.skills.slice(0, 4).map((s) => [s.type, s.name])).toEqual([
      ['Skill 1', 'Charisma B'],
      ['Skill 2', "Dragon's Core B"],
      ['Skill 3', 'Shining Path EX'],
      ['Noble Phantasm (Buster)', 'Excalibur A++']
    ])
    expect(text(altria, 'Charisma B')).toBe(
      "Increase all allies' ATK (3 turns)\nFrom level 1 to 10: ATK Up 9% to 18%.\nCooldown: 7 turns, 5 at the highest level."
    )
    expect(text(altria, 'Excalibur A++')).toContain(
      'From NP level 1 to 5: Damage 400% to 600%; NP Gain 20% (up to 50% with Overcharge).'
    )
    expect(text(altria, 'Load Magical Energy')).toBe(
      'Begin battle with NP charged at 20% for yourself\nFrom level 1 to 10: NP Gain 10% to 20%.'
    )
    expect(text(altria, 'Magic Resistance A')).toContain('It gives: Debuff Resist Up 20%.')
    // without the marks of the game
    expect(text(arash, 'Stella A')).toMatch(
      /^Deal significant damage to all enemies \(strength increases with Overcharge\) \+ Apply Death/
    )
    expect(text(arash, 'Arrow Construction A')).toContain('NP Gain 20% to 30%; HP 1,000 to 3,000.')
  })
  it('refuses a file without most of the Servants', async () => {
    await expect(toFgoBook(few, bytes(fixture('full.json')))).rejects.toThrow(/without skills/)
    await expect(toFgoBook(few, bytes('[{"id":1}]'))).rejects.toThrow(/cannot be read/)
  })
})

describe('what it takes to max a Servant', () => {
  it('adds up levels, Ascensions, skills and Append Skills', () => {
    const { goal, parts, notes } = parseFgoCosts(fixture('costs.json'), '284')
    expect(goal).toContain('level 90')
    const count = (part: number, name: string): number | undefined =>
      parts[part].items.find((i) => i.name === name)?.count
    expect(parts.map((p) => p.name)).toEqual([
      'Levels, up to 90',
      'The four Ascensions',
      'The three skills, up to level 10',
      'The 5 Append Skills, up to level 10',
      'Opening the Append Skills'
    ])
    // 12,148,500 EXP, with cards of 27,000
    expect(parts[0].items[0].count).toBe(450)
    expect(count(1, 'QP')).toBe(4_400_000)
    expect(count(2, 'QP')).toBe(163_200_000)
    expect(count(2, 'Crystallized Lore')).toBe(3)
    expect(count(4, 'Servant Coin')).toBe(600)
    expect(notes?.join(' ')).toContain('90 each time')
  })
  it('refuses another Servant, and who has no Ascension materials has no such part', () => {
    expect(() => parseFgoCosts(fixture('costs.json'), '1')).toThrow(/Servant 284 in place of 1/)
    const mash = { ...JSON.parse(fixture('costs.json')), collectionNo: 1, ascensionMaterials: {} }
    const { parts, notes } = parseFgoCosts(JSON.stringify(mash), '1')
    expect(parts.map((p) => p.name)).not.toContain('The four Ascensions')
    expect(notes?.join(' ')).toContain('come from the story')
  })
})

describe('where to farm the materials', () => {
  const item = (name: string, background: string, more = {}): unknown => ({
    id: 1,
    name,
    background,
    type: 'skillLvUp',
    uses: ['skill', 'ascension'],
    ...more
  })
  const items = JSON.stringify([
    item('Proof of Hero', 'bronze'),
    item('Claw of Chaos', 'gold'),
    item('Not on the site', 'silver'),
    item('Gem of Saber', 'bronze'),
    item('Saber Piece', 'silver'),
    item('Ticket', 'gold', { type: 'eventItem' })
  ])
  const quest = (name: string, ap: number | null, chapter: string, area: string): unknown => ({
    ap_per_drop: ap,
    quest_dropped_from: {
      name,
      main_quest_chapter: { name: chapter },
      main_quest: { name: area }
    }
  })
  const material = page({
    entry: {
      data: {
        Material: {
          name: 'Proof of Hero',
          best_drop_locations: [
            quest('Far', 40, 'Rome', 'Gaul'),
            quest('Near', 18.7, 'Okeanos', 'Okeanos - Ship'),
            quest('Unknown', null, 'London', 'Soho'),
            quest('Middle', 21, 'Orleans', 'Marseille'),
            quest('Too far', 90, 'Fuyuki', 'Bridge')
          ]
        }
      }
    }
  })
  const list = page({
    list: {
      listData: {
        docs: [
          { id: '7', slug: 'proof-of-hero', name: 'Proof of Hero' },
          { id: '8', slug: null, name: 'Claw of Chaos' }
        ]
      }
    }
  })
  it('knows the materials, without what the daily quests give', () => {
    expect(parseMaterials(items).map((m) => m.name)).toEqual([
      'Proof of Hero',
      'Claw of Chaos',
      'Not on the site'
    ])
  })
  it('has the three cheapest quests', () => {
    expect(bestQuests(material)).toEqual([
      ['Near', 'Okeanos - Ship', '18.7'],
      ['Middle', 'Orleans, Marseille', '21'],
      ['Far', 'Rome, Gaul', '40']
    ])
  })
  it('is a page with a table for each rarity; a material that cannot be read is left out', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const guide = await readMaterials(async (url) => {
      if (url.endsWith('nice_item.json')) return items
      if (url.endsWith('/materials')) return list
      return url.endsWith('/proof-of-hero') ? material : '<html><body></body></html>'
    }, 0)
    expect(guide.readAt).toBe('1970-01-01T00:00:00.000Z')
    expect(guide.sections.map((s) => s.title)).toEqual(['Bronze materials'])
    expect(guide.sections[0].tables?.[0].rows[0][0]).toBe('Proof of Hero')
    expect(error).toHaveBeenCalledOnce()
    error.mockRestore()
  })
})
