import { describe, expect, it } from 'vitest'
import { costsOf } from '../../src/main/providers/costs'
import { parseUpgradeCosts } from '../../src/main/providers/costs/gachagg'
import { totalOf } from '../../src/shared/costs'
import { CostsSchema } from '../../src/shared/schemas'
import type { Character, GameId } from '../../src/shared/types'

const page = (body: string): string => `<!DOCTYPE html><html><body>${body}</body></html>`
const who = (game: GameId, name: string, more: Partial<Character> = {}): Character => ({
  id: name.toLowerCase(),
  game,
  name,
  rarity: 5,
  icon: 'i',
  art: 'a',
  ...more
})
type Items = Record<string, string>
/** The markup of gacha.gg: a box for each thing to raise, a line for each step. */
const upgrades = (boxes: Record<string, Items[]>): string =>
  `<div><h2>Upgrade costs</h2></div><div class="grid gap-3">${Object.entries(boxes)
    .map(
      ([name, steps]) =>
        `<section class="card"><h3>${name}</h3><ul>${steps
          .map(
            (items) =>
              `<li><span>Step</span><span>${Object.entries(items)
                .map(
                  ([n, count]) =>
                    `<span class="inline-flex items-center"><img src="/_next/image?url=%2Fimg%2Fg%2F${n[0]}.webp&amp;w=64&amp;q=75"/><span>${n} <span class="font-semibold">×<!-- -->${count}</span></span></span>`
                )
                .join('')}</span></li>`
          )
          .join('')}</ul></section>`
    )
    .join('')}</div>`
/** A list of gacha.gg: the first cell is the row, the others name their column. */
const table = (title: string, columns: string[], rows: string[][]): string =>
  `<div class="section-head"><h2>${title}</h2><span>1</span></div><p>Words.</p><div><div class="card"><div><span>${title}</span></div>${list(columns, rows)}</div></div>`
const list = (columns: string[], rows: string[][]): string =>
  `<ul>${rows
    .map(
      ([key, ...cells]) =>
        `<li><span>${key}</span>${cells.map((c, i) => `<span><span class="text-muted md:hidden">${columns[i]}<!-- -->: </span>${c}</span>`).join('')}</li>`
    )
    .join('')}</ul>`
/** The data a page made with Next.js carries in its scripts. */
const data = (...lines: [string, unknown][]): string =>
  `<script>self.__next_f.push(${JSON.stringify([1, lines.map(([id, v]) => `${id}:${JSON.stringify(v)}\n`).join('')])})</script>`
const roster = (...names: string[]): string =>
  data([
    '1',
    {
      chars: names.map((name) => ({
        slug: name.toLowerCase(),
        name,
        imageUrl: '/img/a.webp',
        card: '/img/c.webp'
      })),
      total: names.length,
      pages: 1
    }
  ])

const read = (
  c: Character,
  pages: Record<string, string>,
  index: Record<string, string> = {},
  others: Character[] = []
): ReturnType<typeof costsOf> => {
  const getText = async (url: string): Promise<string> => {
    const key = Object.keys(pages).find((k) => url.endsWith(k))
    if (key === undefined) throw new Error(`not expected: ${url}`)
    return key.endsWith('.json') ? pages[key] : page(pages[key])
  }
  return costsOf(c, {
    characters: [c, ...others],
    getText,
    getLargeText: getText,
    buildIndex: async () => index
  })
}
/** The two lists of Kaption, in each of the ways it writes them. */
const kaption = (line: (name: string, n: string) => string): string =>
  `<section id="materials"><h3>Ascension, to max level</h3><ul>${line('Seal', '4')}${line('Coin', '800,000')}</ul><h3>All skills to max</h3><ul>${line('Chip', '25')}</ul></section>`
const amounts = (costs: Awaited<ReturnType<typeof costsOf>>): Record<string, number> =>
  Object.fromEntries(totalOf(costs).map((i) => [i.name, i.count]))

describe('costs on the page of a character', () => {
  it('are added up by part, with the pictures of the site and without its own total', () => {
    const { parts } = parseUpgradeCosts(
      page(
        upgrades({
          Ascension: [{ Credit: '4,000', Core: '5' }, { Credit: '8,000' }],
          Totals: [{ Credit: '12,000', Core: '5' }]
        })
      )
    )
    expect(parts).toEqual([
      {
        name: 'Ascension',
        items: [
          { name: 'Credit', count: 12000, icon: 'https://www.gacha.gg/img/g/C.webp' },
          { name: 'Core', count: 5, icon: 'https://www.gacha.gg/img/g/C.webp' }
        ]
      }
    ])
  })
  it('keep a number that is part of the name', () =>
    expect(
      parseUpgradeCosts(page(upgrades({ Skills: [{ 'Skill Summary - 3': '8' }] }))).parts[0]
        .items[0]
    ).toMatchObject({ name: 'Skill Summary - 3', count: 8 }))
  it('say what the site names without its cost', () =>
    expect(
      parseUpgradeCosts(page(upgrades({ Skills: [{ A: '1' }], 'Module: X': [{}] }))).unknown
    ).toEqual(['Module: X']))
  it('a page that changed is refused, one without costs is empty', () => {
    expect(parseUpgradeCosts(page('<h2>Profile</h2>')).parts).toEqual([])
    expect(() => parseUpgradeCosts(page('<div><h2>Upgrade costs</h2></div><div></div>'))).toThrow(
      'layout changed?'
    )
    expect(() =>
      parseUpgradeCosts(
        page('<div><h2>Upgrade costs</h2></div><div><section><h3>A</h3><b>B ×3</b></section></div>')
      )
    ).toThrow('layout changed?')
  })
})

describe('costs of each game', () => {
  it('Honkai Star Rail: the traces and the books of the levels', async () => {
    const costs = await read(who('hsr', 'Acheron'), {
      '/characters': roster('Acheron'),
      '/characters/acheron': upgrades({ Ascension: [{ Credit: '308,000' }] }),
      '/progression': table(
        'Character EXP',
        ['Total EXP', "Traveler's Guide"],
        [
          ['Lv. 70', '2,853,120', '143'],
          ['Lv. 80', '5,797,920', '290']
        ]
      )
    })
    expect(costs.goal).toBe('level 80, with every trace')
    expect(amounts(costs)).toEqual({ "Traveler's Guide": 290, Credit: 888_000 })
    expect(CostsSchema.parse(costs)).toEqual(costs)
  })
  it('Honkai Star Rail: the skills the page leaves out are added, until it has them', async () => {
    const skill = { Credit: '180,000', T1: '2', E1: '5', T2: '5', E2: '5', T3: '8', E3: '4' }
    const of = (path: string, more: Record<string, Items[]> = {}): ReturnType<typeof costsOf> =>
      read(who('hsr', 'Aha', { path }), {
        '/characters': roster('Aha'),
        '/characters/aha': upgrades({
          Ascension: [{ Credit: '1' }],
          Basic: [skill],
          ...{ Skill: [{ Credit: '1' }], Ultimate: [{ Credit: '1' }], Talent: [{ Credit: '1' }] },
          Traces: [{ Credit: '1' }],
          ...more
        }),
        '/progression': table(
          'Character EXP',
          ['Total EXP', "Traveler's Guide"],
          [['Lv. 80', '5,797,920', '290']]
        )
      })
    expect(amounts(await of('Warlock'))).toMatchObject({ T1: 2, E3: 4 })
    const memory = await of('Memory')
    expect(amounts(memory)).toMatchObject({ T1: 6, E1: 15, E3: 12 })
    expect(memory.notes.join()).toContain('Memosprite skill and Memosprite talent')
    expect(amounts(await of('Elation'))).toMatchObject({ T1: 5, E1: 12, T3: 32, E3: 18 })
    expect(amounts(await of('Elation', { New: [{ T1: '1' }] }))).toMatchObject({ T1: 3, E3: 4 })
  })
  describe('Arknights', () => {
    const columns = ['Promotion', 'Level cap', 'EXP', 'LMD', 'Promotion fee']
    const progression = table('By promotion', columns, [
      ['6★', 'Elite 1', '80', '300', '30', '10'],
      ['6★', 'Elite 2', '90', '700', '70', ''],
      ['3★', 'Elite 0', '40', '10', '1', '10,000'],
      ['3★', 'Elite 1', '55', '20', '2', ''],
      ['2★', 'Elite 0', '30', '5', '4', '']
    ])
    const of = (name: string, rarity: number, own: string): ReturnType<typeof costsOf> =>
      read(who('ak', name, { rarity }), {
        '/characters': roster('Aak', 'Ansel', 'Yato'),
        [`/characters/${name.toLowerCase()}`]: own,
        '/progression': progression
      })
    it('the levels by rarity; the promotions of the page are not counted twice', async () => {
      const costs = await of(
        'Aak',
        6,
        upgrades({
          Promotion: [{ LMD: '10' }],
          'Mastery: A': [{ B: '1' }],
          'Module: X': [{ B: '2' }]
        })
      )
      expect(costs.goal).toBe('Elite 2, level 90, with every mastery and module')
      expect(amounts(costs)).toEqual({ 'Operator EXP': 1000, LMD: 110, B: 3 })
    })
    it('a promotion the page leaves out is that of the table', async () => {
      const costs = await of('Ansel', 3, upgrades({ 'Skill levels': [{ B: '1' }] }))
      expect(costs.goal).toBe('Elite 1, level 55, with every skill level')
      expect(amounts(costs).LMD).toBe(10_003)
    })
    it('one or two stars take only their levels', async () =>
      expect(await of('Yato', 2, '')).toMatchObject({
        goal: 'level 30',
        parts: [{ name: 'Levels' }]
      }))
    describe('of the others a page without costs sends to the files of the game', () => {
      const files = (characters: unknown): Record<string, string> => ({
        '/character_table.json': JSON.stringify(characters),
        '/item_table.json': JSON.stringify({
          items: { '4001': { name: 'LMD' }, a: { name: 'Chip' }, b: { name: 'Book' } }
        }),
        '/uniequip_table.json': JSON.stringify({
          equipDict: {
            1: { charId: 'aak', uniEquipName: 'Badge', itemCost: null },
            2: { charId: 'aak', uniEquipName: 'Gift', itemCost: { 1: {}, 2: {} } },
            3: { charId: 'aak', uniEquipName: 'Kit', itemCost: { 1: [{ id: 'b', count: 7 }] } },
            4: { charId: 'who', uniEquipName: 'Other', itemCost: { 1: [{ id: 'b', count: 9 }] } }
          }
        })
      })
      const at = (characters: unknown, name = 'Aak'): ReturnType<typeof costsOf> =>
        read(who('ak', name, { rarity: 6 }), {
          '/characters': roster('Aak'),
          [`/characters/${name.toLowerCase().replace(' ', '-')}`]: '',
          '/progression': progression,
          ...files(characters)
        })
      const aak = {
        description: 'a brace } and a "quote"',
        phases: [{ evolveCost: null }, { evolveCost: [{ id: 'a', count: 5 }] }],
        allSkillLvlup: [{ lvlUpCost: [{ id: 'b', count: 2 }] }],
        skills: [{ levelUpCostCond: [{ levelUpCost: [{ id: 'b', count: 3 }] }] }]
      }
      it('which have who is new', async () => {
        const costs = await at({ who: { phases: 'not read' }, aak })
        expect(costs.goal).toBe('Elite 2, level 90, with every mastery and module')
        expect(amounts(costs)).toEqual({ 'Operator EXP': 1000, LMD: 110, Chip: 5, Book: 12 })
        expect(costs.notes).toEqual([
          'Module: Gift: the files of the game ask no materials for it.'
        ])
        expect(costs.sources.map((s) => s.label)).toEqual(['gacha.gg', 'ArknightsGamedata'])
      })
      it('or do not: then there is no answer', async () => {
        await expect(at({})).rejects.toMatchObject({ status: 404 })
        // looked for by name, as the list does not have them either
        await expect(at({}, 'New One')).rejects.toThrow('the costs of New One')
      })
      it('and a file that changed is refused', async () =>
        expect(at({ aak: { ...aak, phases: 3 } })).rejects.toThrow())
    })
    it('who is raised by missions takes nothing, and it is told', async () => {
      const costs = await read(who('ak', 'Raidian', { id: 'char_4195_radian' }), {})
      expect(costs.parts).toEqual([])
      expect(costs.notes[0]).toContain('Nothing to spend')
      expect(CostsSchema.parse(costs)).toEqual(costs)
    })
  })
  it('Zenless Zone Zero: the amounts are those of the game, whatever way Game8 writes them', async () => {
    const line = (name: string, n: string): string =>
      `<div class='align'><a href=x><img alt='x'> ${name}</a> <b>${n}</b></div>`
    const block = (title: string, ...lines: string[]): string =>
      `<table><tr><th>${title}</th></tr><tr><td>${lines.join('')}</td></tr></table>`
    const own = (denny: string): string =>
      block(
        'Total Promotion Materials',
        ...[line('Basic Seal', 'x2'), line('Advanced Seal', 'x32')],
        ...[line('Buster Seal', 'x30'), line('Denny', denny)]
      ) +
      block(
        'Total Skill Upgrade Materials',
        ...[line('Basic Chip', 'x5'), line('Advanced Chip', 'x15')],
        ...[line('Special Chip', 'Chip x50'), line('Pass', 'x1'), line('Denny', 'x500,000')]
      ) +
      block(
        'Total Core Skill Upgrade Materials',
        "<div class='align'><b>Boss Material x9</b></div>",
        ...[line('Data', 'x60'), line('Denny', 'x400,000')]
      )
    const url = 'https://game8.co/games/Zenless-Zone-Zero/archives/1'
    const levels =
      'Reaching level 60, the maximum level, requires EXP, around 900,000 points. This translates roughly to using 300 Senior Investigator Logs.'
    const at = (denny: string): ReturnType<typeof costsOf> =>
      read(
        who('zzz', 'Anby'),
        { '/archives/1': own(denny), '/exp-level-60-investigator-log/': levels },
        { Anby: url }
      )
    expect(amounts(await at('x800,000'))).toEqual({
      'Senior Investigator Log': 300,
      'Basic Seal': 4,
      'Advanced Seal': 32,
      'Buster Seal': 30,
      Denny: 3_705_000,
      'Basic Chip': 25,
      'Advanced Chip': 75,
      'Special Chip': 250,
      Pass: 5,
      'Boss Material': 9,
      Data: 60
    })
    await expect(at('x900,000')).rejects.toThrow('has the game changed?')
    // Game8 does not have the page, or its materials, yet: Kaption does
    const other = kaption(
      (name, n) =>
        `<li class="kc-mat"><span class="kc-mat-icon" aria-hidden="true">?</span><span class="kc-mat-count">×${n}</span><span class="kc-mat-name">${name}</span></li>`
    )
    const indexes: Record<string, string>[] = [{}, { Anby: url }]
    for (const index of indexes) {
      const costs = await read(
        who('zzz', 'Anby'),
        {
          '/archives/1': '<h2>Anby</h2>',
          '/exp-level-60-investigator-log/': levels,
          '/zenless-zone-zero/anby/': other
        },
        index
      )
      expect(amounts(costs)).toEqual({
        'Senior Investigator Log': 300,
        Seal: 4,
        Coin: 800_000,
        Chip: 25
      })
      expect(costs.sources[0].label).toBe('Kaption')
    }
    await expect(
      read(who('zzz', 'Anby'), {
        '/exp-level-60-investigator-log/': levels,
        '/zenless-zone-zero/anby/': '<h1>Anby</h1>'
      })
    ).rejects.toThrow('layout changed?')
  })
  describe('the planner of Endfield and Silver Palace', () => {
    const planner = {
      d: {
        exp: [
          {
            upTo: 3,
            items: [
              ['small', 10],
              ['big', 100]
            ]
          },
          { upTo: 5, items: [['other', 50]] }
        ],
        items: {
          item_gold: { i: '/img/gold.webp', n: 'T-Creds' },
          big: { n: 'Big Book' },
          other: { n: 'Other Book' },
          ore: { n: 'Ore' }
        },
        levels: [
          [90, 1],
          [20, 2],
          [70, 3],
          [40, 4],
          [-1, -1]
        ],
        stages: [{ cap: 3 }, { cap: 5 }],
        operators: [
          {
            id: 'chr_1',
            slug: 'arcane',
            name: 'Arcane',
            promos: [{ cost: [['ore', 3]] }],
            skills: [
              { name: 'Hit', type: 'Basic attack', costs: { 2: [['ore', 1]], 3: [['ore', 2]] } }
            ],
            extras: [
              { kind: 'Talent', cost: [['ore', 4]] },
              { kind: 'Talent', cost: [['item_gold', 5]] }
            ]
          }
        ]
      }
    }
    const at = (c: Character, p: unknown = planner): ReturnType<typeof costsOf> =>
      read(c, { '/planner': data(['3', ['$', '$L1', null, p]]) })
    it('gives the levels in the largest books of each range, and every part', async () => {
      const costs = await at(who('ef', 'Arcane', { id: 'chr_1' }))
      expect(costs.parts.map((p) => p.name)).toEqual([
        'Levels',
        'Promotions',
        'Basic attack: Hit',
        'Talents'
      ])
      expect(amounts(costs)).toEqual({ 'Big Book': 2, 'Other Book': 3, 'T-Creds': 15, Ore: 10 })
    })
    it('finds by name who has another id there', async () =>
      expect((await at(who('ef', 'Arcane', { id: 'chr_other' }))).parts).toHaveLength(4))
    it('gives the levels of who it does not have, and Kaption the rest', async () => {
      const costs = await read(who('ef', 'Mí & Mi'), {
        '/planner': data(['3', ['$', '$L1', null, planner]]),
        '/arknights-endfield/mi-and-mi/': kaption(
          (name, n) =>
            `<li><span class="grid"><span class="block">${name}</span><span class="kc-display">× ${n}</span></span></li>`
        )
      })
      expect(amounts(costs)).toMatchObject({ 'Big Book': 2, Seal: 4, Chip: 25 })
      expect(costs.sources.map((s) => s.label)).toEqual(['Kaption', 'gacha.gg'])
    })
    it('of Silver Palace does not have who is to come', async () =>
      expect(at(who('sp', 'Nobody'))).rejects.toMatchObject({ status: 404 }))
    it('another shape is refused', async () =>
      expect(at(who('ef', 'Arcane'), { d: { ...planner.d, stages: 3 } })).rejects.toThrow(
        'layout changed?'
      ))
  })
  it('Browndust 2: the rank-ups of the rarity and the skills of every costume', async () => {
    const costs = await read(who('bd2', 'Alec', { aliases: ['Pirate Alec', 'Idol Alec'] }), {
      '/progression': `<main><article><h2>Rank</h2><p>5-star characters</p><p>Stage 1: level cap 50</p><p>1 ★5 Rank-up Star + 1,000 Gold</p><p>Stage 2: level cap 100</p><p>2 ★5 Rank-up Star + 2,000 Gold</p><p>4-star characters</p><p>Stage 1: level cap 40</p><p>9 ★4 Rank-up Star + 1,000 Gold</p><h2>Costume levels</h2><p>Burst 1</p><p>1,500,000 Gold + 60 Spark of Rampage</p><dl><div><dt>5-star costume (165)</dt><dd>860,000 Gold + 3,000 Magic Crystal of the costume's element + 3 Tear of Goddess</dd></div></dl></article></main>`
    })
    expect(costs.goal).toBe(
      'level 100, engraved and awakened, with the skill tree of all its 2 costumes'
    )
    expect(amounts(costs)).toEqual({
      EXP: 1_504_810,
      'Rank-up Star': 3,
      Gold: 5_223_000,
      'Engraving Scroll': 1110,
      'Essence of Life': 100,
      'Essence of Strength': 100,
      'Essence of Perseverance': 100,
      'Awakening Elixir': 200,
      'Magic Crystal of its element': 6000,
      'Tear of Goddess': 6
    })
    // copies of the costumes: told, and not in the total
    expect(costs.parts.at(-1)).toEqual({
      name: '2 costumes to +5',
      items: [{ name: 'Costume Design', count: 10 }],
      copies: true
    })
    expect(costs.notes[0]).toContain('4,500,000 Gold and 180 Spark of Rampage')
  })
  describe('Chaos Zero Nightmare', () => {
    const curve = `<table><tr>${['Level', 'Combatant EXP', 'Combatant total', 'Partner total'].map((h) => `<th>${h}</th>`).join('')}</tr><tr><td>1</td><td>100</td><td>100</td><td>90</td></tr><tr><td>61</td><td>62,300</td><td>840,500</td><td></td></tr></table>`
    const rita = upgrades({
      Ascension: [{ Unit: '1,000' }],
      'Limit breaks': [{ 'Memory Code - Rita': '1' }, { 'Memory Code - Rita': '1' }]
    })
    const potential = { 'Potential nodes': [{ Unit: '5', 'Stone of Justice': '22' }] }
    const of = (...others: Character[]): ReturnType<typeof costsOf> =>
      read(
        who('czn', 'Rita', { element: 'Justice' }),
        {
          '/exp_curve/': curve,
          '/characters/rita': rita,
          '/characters/void': upgrades(potential),
          '/characters/new': rita,
          '/characters/just': upgrades(potential)
        },
        {},
        others
      )
    it('the EXP to the last level, and what the page does not have yet is told', async () => {
      const costs = await of(who('czn', 'Void', { element: 'Void' }))
      expect(costs.goal).toBe('level 62, with every ascension')
      expect(amounts(costs)).toEqual({ EXP: 840_500, Unit: 253_150 })
      expect(costs.parts[2]).toMatchObject({ copies: true, items: [{ count: 2 }] })
      expect(costs.notes.join()).toContain('potential nodes yet')
    })
    it('the potential is that of who has the same element', async () => {
      const costs = await of(
        who('czn', 'New', { element: 'Justice' }),
        who('czn', 'Just', { element: 'Justice' })
      )
      expect(costs.goal).toBe('level 62, with every ascension and potential node')
      expect(amounts(costs)).toEqual({ EXP: 840_500, Unit: 253_155, 'Stone of Justice': 22 })
      expect(costs.notes.join()).toContain('everybody of its element')
    })
  })
  it('OUTERPLANE: the columns of the rarity, and four skills', async () => {
    const el = (tag: string, children: unknown): unknown => ['$', tag, null, { children }]
    const cell = (...parts: unknown[]): unknown => el('td', parts)
    const item = (name: string, n: number): unknown =>
      el('span', [['$', '$L9', null, { content: 'a tip', children: el('b', name) }], ' ×', n])
    const grid = (...rows: unknown[][]): unknown =>
      el(
        'div',
        el(
          'table',
          rows.map((r) => el('tr', r))
        )
      )
    const head = (...names: string[]): unknown[] => names.map((n) => el('th', n))
    const html = data(
      [
        '5',
        grid(head('Lv. range', '2', '3'), [
          cell('Lv.100 → Lv.', 120),
          cell(item('Memory', 40), '400,000'),
          '$L6'
        ])
      ],
      ['6', cell(item('Memory', 50), '500,000')],
      [
        '7',
        grid(head('Upgrade Level', '2', '3'), [
          cell('Lv2'),
          cell(item('Manual', 3)),
          cell(item('Manual', 5))
        ])
      ],
      [
        '8',
        grid(head('Lv.', 'Materials', 'Gold'), [
          cell('+1'),
          cell(item('Hammer', 5), item('Memory Stone', 10)),
          cell('100,000')
        ])
      ],
      [
        'a',
        grid(head('Node', 'Cost'), [
          cell('All three trees at max level'),
          cell(item('Token', 900), '4,500,000')
        ])
      ]
    )
    const of = (exp: number[]): ReturnType<typeof costsOf> =>
      read(who('x-outerplane', 'Aer', { rarity: 3 }), {
        '/heroes-growth': html,
        '/exp-character.json': JSON.stringify(exp)
      })
    // the place in the list is the level
    const costs = await of([0, ...Array.from({ length: 120 }, (_, i) => i * 100)])
    expect(costs.goal).toBe('level 120, with every skill')
    expect(amounts(costs)).toEqual({
      EXP: 11_900,
      Memory: 50,
      Gold: 5_100_000,
      Manual: 20,
      Token: 900,
      Hammer: 5,
      'Memory Stone': 10
    })
    await expect(of([0, 0, 100])).rejects.toThrow('format changed?')
  })
  it('Echocalypse: the advancement of the rarity its page tells', async () => {
    const own = '<div><span>Rarity</span><span>MR</span></div>'
    const costs = await read(who('x-echocalypse', 'Ahun'), {
      '/characters/ahun': own + upgrades({ 'Star-up': [{ 'Ahun Bio-Chip': '60' }] }),
      '/progression':
        table(
          'Levels',
          ['Total EXP'],
          [
            ['100', '53'],
            ['200', '265']
          ]
        ) +
        `<details><summary>SSR<!-- --> Cases: T0 to T<!-- -->20</summary><div>${list(['Coins', 'Materials'], [['T1', '9', '']])}</div></details>` +
        `<details><summary>MR<!-- --> Cases: T0 to T<!-- -->20</summary><div>${list(
          ['Coins', 'Materials'],
          [
            ['T19', '1,000', 'Treaty x110'],
            ['T20', '0', '']
          ]
        )}</div></details>` +
        table(
          'MR Soul',
          ['Cost'],
          [
            ['0', 'Anchor Chip x3'],
            ['1', 'Anchor Chip x5']
          ]
        )
    })
    expect(costs.goal).toBe('level 200 and advancement T20')
    expect(amounts(costs)).toEqual({ EXP: 265, Coins: 1000, Treaty: 110, 'Anchor Chip': 8 })
  })
  it('Another Eden: every class up to that of the character', async () => {
    const costs = await read(who('x-another-eden', 'Aldo', { rarity: 4 }), {
      '/progression':
        table(
          'Class ranks and costs',
          ['Level cap', 'Class change'],
          [
            ['3★', 'Lv. 50', '1 Murmur Script'],
            ['4★', 'Lv. 60', '30 Murmur Script, 1 class Tome'],
            ['5★', 'Lv. 80', '90 Murmur Script']
          ]
        ) +
        table(
          'Skill boards',
          ['SP to finish'],
          [
            ['3★', '16'],
            ['4★', '27'],
            ['5★', '27']
          ]
        ) +
        table(
          'EXP to each level',
          ['Total EXP'],
          [
            ['Lv. 60', '18,826'],
            ['Lv. 80', '56,490']
          ]
        )
    })
    expect(amounts(costs)).toEqual({
      EXP: 18_826,
      'Murmur Script': 31,
      'Tome of its class': 1,
      SP: 43
    })
  })
  it('any other game: what its page lists, or nothing', async () => {
    const own = { '/characters/a': upgrades({ Levels: [{ Coin: '3' }] }) }
    expect(amounts(await read(who('x-some-game', 'A'), own))).toEqual({ Coin: 3 })
    await expect(
      read(who('x-some-game', 'A'), { '/characters/a': '<h2>Profile</h2>' })
    ).rejects.toMatchObject({ status: 404 })
  })
})
