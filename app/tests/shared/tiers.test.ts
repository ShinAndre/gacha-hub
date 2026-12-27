import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseCharacters } from '../../src/main/providers/hsr/characters'
import { parseBeebomTier } from '../../src/main/providers/hsr/tier-beebom'
import { parseGame8Tier } from '../../src/main/providers/hsr/tier-game8'
import {
  disagreementNotes,
  disagreements,
  OTHER_TIER,
  rankedNames,
  resolveTier,
  tierOrdinal,
  tierRows,
  unratedCharacters
} from '../../src/shared/tiers'
import type { Character, TierList } from '../../src/shared/types'

const ch = (id: string, name: string): Character => ({
  id,
  game: 'hsr',
  name,
  rarity: 5,
  icon: '',
  art: ''
})
const chars = [ch('1', 'Alpha'), ch('2', 'Beta'), ch('3', 'Gamma')]
const tl = (source: string, tiers: string[], entries: [string, string][]): TierList => ({
  source,
  sourceUrl: 'https://x.test',
  modes: [
    {
      mode: 'Overall',
      tiers,
      entries: entries.map(([n, t]) => ({ characterId: null, sourceName: n, tier: t }))
    }
  ]
})

describe('two names without a separator', () => {
  const op = (id: string, name: string): Character => ({ ...ch(id, name), game: 'ak' })
  const ops = [
    op('1', 'Alpha'),
    op('2', 'Beta'),
    op('3', "Wiš'adel"),
    op('4', 'W'),
    op('5', 'Mon3tr'),
    op('6', "Kal'tsit")
  ]
  const resolved = (
    names: string[],
    list = ops,
    game: Character['game'] = 'ak'
  ): [string, string | null][] =>
    resolveTier(
      tl(
        'PocketGamer',
        ['S'],
        names.map((n) => [n, 'S'])
      ),
      list,
      game
    ).modes[0].entries.map((e) => [e.sourceName, e.characterId])

  it('are two characters when both halves are names of the roster', () => {
    expect(resolved(['Alpha Beta'])).toEqual([
      ['Alpha', '1'],
      ['Beta', '2']
    ])
    expect(resolved(['Dan Heng Beta'], [...ops, op('7', 'Dan Heng')])).toEqual([
      ['Dan Heng', '7'],
      ['Beta', '2']
    ])
  })
  it('stay one unmatched name when a half is unknown or the split is not clear', () => {
    expect(resolved(['Alpha Omega'])).toEqual([['Alpha Omega', null]])
    expect(resolved(['Omega'])).toEqual([['Omega', null]])
    const unclear = [op('5', 'A'), op('6', 'B C'), op('7', 'A B'), op('8', 'C')]
    expect(resolved(['A B C'], unclear)).toEqual([['A B C', null]])
  })
  it('stay one name when it is a character of its own', () => {
    expect(resolved(['Alpha Beta'], [...ops, op('9', 'Alpha Beta')])).toEqual([['Alpha Beta', '9']])
  })
  it.each([
    "Wiš'adel (W)",
    "Mon3tr (Kal'tsit)",
    "Mon3tr [Kal'tsit]",
    '(Alpha) Beta',
    'Alpha [Beta'
  ])('%s stays one name: brackets hold another name of the same character', (name) =>
    expect(resolved([name])).toEqual([[name, null]])
  )
  it('stay one name when a half has an entry of its own in the same mode', () => {
    expect(resolved(["Wis'adel W", 'W'])).toEqual([
      ["Wis'adel W", null],
      ['W', '4']
    ])
    expect(resolved(['W', "Wis'adel W"])).toEqual([
      ['W', '4'],
      ["Wis'adel W", null]
    ])
    expect(resolved(["Wis'adel", "Wis'adel W"])).toEqual([
      ["Wis'adel", '3'],
      ["Wis'adel W", null]
    ])
  })
  it('stay one name in the games whose lists do not need it', () => {
    const hsr = [ch('1', 'Fugue'), ch('2', 'Tingyun')]
    for (const name of ['Fugue (Tingyun)', 'Fugue Tingyun'])
      expect(resolved([name], hsr, 'hsr')).toEqual([[name, null]])
  })
})

describe('tierOrdinal', () => {
  it('maps both sources onto a common scale', () => {
    expect(tierOrdinal('hsr', 'Game8', 'SS')).toBe(tierOrdinal('hsr', 'Beebom', 'SS'))
    expect(tierOrdinal('hsr', 'Game8', 'S')).toBe(tierOrdinal('hsr', 'Beebom', 'S'))
    expect(tierOrdinal('hsr', 'Game8', 'S+')).toBeGreaterThan(tierOrdinal('hsr', 'Game8', 'S')!)
    expect(tierOrdinal('hsr', 'Game8', 'SS')).toBeGreaterThan(tierOrdinal('hsr', 'Game8', 'S+')!)
    expect(tierOrdinal('hsr', 'Beebom', 'D')).toBeLessThan(tierOrdinal('hsr', 'Beebom', 'C')!)
  })
  it('unknown source or tier -> null', () => {
    expect(tierOrdinal('hsr', 'Nope', 'S')).toBeNull()
    expect(tierOrdinal('hsr', 'Game8', 'Z')).toBeNull()
    expect(tierOrdinal('hsr', 'constructor', 'name')).toBeNull()
  })
  it('each game has its own scale', () => {
    expect(tierOrdinal('hsr', 'Game8', 'SS')).toBe(6)
    expect(tierOrdinal('zzz', 'Unknown', 'S')).toBeNull()
  })
})

describe('resolveTier', () => {
  it('fills characterId by name and leaves unmatched null', () => {
    const r = resolveTier(
      tl(
        'Game8',
        ['S'],
        [
          ['Alpha', 'S'],
          ['Unknown', 'S']
        ]
      ),
      chars,
      'hsr'
    )
    expect(r.modes[0].entries.map((e) => e.characterId)).toEqual(['1', null])
    expect(r.game).toBe('hsr')
  })
  it('keeps one entry per character and mode, with the best tier', () => {
    const wil = { ...chars[0], aliases: ['Splash Queen', 'Rose'] }
    const list = tl(
      'Game8',
      ['S', 'A'],
      [
        ['Splash Queen', 'A'],
        ['Beta', 'A'],
        ['Rose', 'S'],
        ['Alpha', 'A'],
        ['Nobody', 'S'],
        ['Nobody', 'A']
      ]
    )
    list.modes.push({
      mode: 'DPS',
      tiers: ['A'],
      entries: [{ characterId: null, sourceName: 'Alpha', tier: 'A' }]
    })
    const [overall, dps] = resolveTier(list, [wil, chars[1]], 'hsr').modes
    expect(overall.entries).toEqual([
      { characterId: '2', sourceName: 'Beta', tier: 'A' },
      { characterId: '1', sourceName: 'Rose', tier: 'S', note: ['Rose'] },
      { characterId: null, sourceName: 'Nobody', tier: 'S' },
      { characterId: null, sourceName: 'Nobody', tier: 'A' }
    ])
    expect(dps.entries).toEqual([{ characterId: '1', sourceName: 'Alpha', tier: 'A' }])
  })
  it('the scale wins over the order of the tiers on the page', () => {
    const r = resolveTier(
      tl(
        'Game8',
        ['A', 'SS'],
        [
          ['Alpha', 'A'],
          ['Alpha', 'SS']
        ]
      ),
      chars,
      'hsr'
    )
    expect(r.modes[0].entries.map((e) => e.tier)).toEqual(['SS'])
  })
  it('with a tier that is not on the scale the order of the page decides, for every tier', () => {
    const best = (tiers: string[], ...own: string[]): string[] =>
      resolveTier(
        tl(
          'Game8',
          tiers,
          own.map((t) => ['Alpha', t])
        ),
        chars,
        'hsr'
      ).modes[0].entries.map((e) => e.tier)
    const tiers = ['SS', 'SSS', 'S', 'A']
    expect(best(tiers, 'S', 'SSS')).toEqual(['SSS'])
    expect(best(tiers, 'SSS', 'SS')).toEqual(['SS'])
    expect(best(['A', 'SSS', 'S'], 'S', 'SSS', 'A')).toEqual(['A'])
  })
  it('the note names everything that has the best tier, once, with the character itself when it is one of them', () => {
    const wil = { ...chars[0], aliases: ['Splash Queen', 'Rose', 'Thorn'] }
    const note = (...entries: [string, string][]): string[] | undefined => {
      const { entries: found } = resolveTier(tl('Game8', ['S', 'A'], entries), [wil], 'hsr')
        .modes[0]
      expect(found).toHaveLength(1)
      return found[0].note
    }
    expect(note(['Rose', 'S'], ['Splash Queen', 'S'], ['Thorn', 'A'], ['Rose', 'S'])).toEqual([
      'Rose',
      'Splash Queen'
    ])
    expect(note(['Thorn', 'A'], ['Rose', 'S'], ['ALPHA', 'S'])).toEqual(['Rose', 'Alpha'])
    expect(note(['Alpha', 'S'], ['Alpha', 'S'], ['Rose', 'A'])).toBeUndefined()
  })
  it('a list that is already resolved stays the same', () => {
    const wil = { ...chars[0], aliases: ['Splash Queen', 'Rose'] }
    const once = resolveTier(
      tl(
        'Game8',
        ['S'],
        [
          ['Rose', 'S'],
          ['Splash Queen', 'S'],
          ['Beta', 'S']
        ]
      ),
      [wil, chars[1]],
      'hsr'
    )
    expect(resolveTier(once, [wil, chars[1]], 'hsr')).toEqual(once)
  })
  it('without a scale the order of the tiers on the page decides', () => {
    const r = resolveTier(
      tl(
        'New',
        ['X', 'Y'],
        [
          ['Alpha', '?'],
          ['Alpha', 'Y'],
          ['Alpha', 'X'],
          ['Alpha', 'Y']
        ]
      ),
      chars,
      'zzz'
    )
    expect(r.modes[0].entries.map((e) => e.tier)).toEqual(['X'])
  })
  it('drops the pictures of the host that does not allow them, also from an old cache', () => {
    const list = tl(
      'Game8',
      ['S'],
      [
        ['Nobody', 'S'],
        ['Other', 'S']
      ]
    )
    list.modes[0].entries[0].sourceIcon = 'https://img.game8.co/1/a.png/show'
    list.modes[0].entries[1].sourceIcon = 'https://x.test/a.png'
    const icons = resolveTier(list, chars, 'hsr').modes[0].entries.map((e) => e.sourceIcon)
    expect(icons).toEqual([undefined, 'https://x.test/a.png'])
  })
})

describe('rankedNames', () => {
  const list = (source: string, ...modes: (string[] | undefined)[]): TierList => ({
    source,
    sourceUrl: '',
    modes: modes.map((note, i) => ({
      mode: `M${i}`,
      tiers: ['S'],
      entries: [
        { characterId: '1', sourceName: 'x', tier: 'S', ...(note ? { note } : {}) },
        { characterId: null, sourceName: 'y', tier: 'S' }
      ]
    }))
  })
  it('gives each source with notes on the character, every name once over its modes', () => {
    const lists = [
      list('One', ['Rose', 'Alpha'], undefined, ['Thorn', 'Rose']),
      list('Two', undefined),
      list('Three', ['Rose'])
    ]
    expect(rankedNames(lists, '1')).toEqual([
      { source: 'One', names: ['Rose', 'Alpha', 'Thorn'] },
      { source: 'Three', names: ['Rose'] }
    ])
    expect(rankedNames(lists, '2')).toEqual([])
  })
})

describe('disagreements', () => {
  const g8 = resolveTier(
    tl(
      'Game8',
      ['SS', 'S+', 'S', 'A', 'B', 'C'],
      [
        ['Alpha', 'SS'],
        ['Beta', 'S'],
        ['Gamma', 'A']
      ]
    ),
    chars,
    'hsr'
  )
  const bb = resolveTier(
    tl(
      'Beebom',
      ['SS', 'S', 'A', 'B', 'C', 'D'],
      [
        ['Alpha', 'A'],
        ['Beta', 'A'],
        ['Gamma', 'A']
      ]
    ),
    chars,
    'hsr'
  )
  it('flags gaps of 2+ levels only', () => {
    // Alpha SS(6) vs A(3): gap 3. Beta S(4) vs A(3): gap 1. Gamma equal.
    expect([...disagreements([g8, bb])]).toEqual(['1'])
    // a list on trial is not set against the others
    const trial = { ...bb, experimental: { about: [], basis: '' } }
    expect(disagreements([g8, trial]).size).toBe(0)
  })
  it('uses the scale of the game of the list; without one it is Honkai Star Rail', () => {
    expect(
      disagreements([
        { ...g8, game: 'zzz' },
        { ...bb, game: 'zzz' }
      ]).size
    ).toBe(0)
    expect([
      ...disagreements([
        { ...g8, game: undefined },
        { ...bb, game: undefined }
      ])
    ]).toEqual(['1'])
  })
  it('needs two lists', () => {
    expect(disagreements([g8]).size).toBe(0)
  })
})

describe('disagreements between lists with several modes', () => {
  const list = (source: string, modes: Record<string, [string, string][]>): TierList =>
    resolveTier(
      {
        source,
        sourceUrl: '',
        modes: Object.entries(modes).map(([mode, e]) => ({
          ...tl(source, ['SS', 'S', 'A', 'B', 'C'], e).modes[0],
          mode
        }))
      },
      chars,
      'hsr'
    )
  const flagged = (...lists: TierList[]): string[] => [...disagreements(lists)]

  it('compares the mode of the same name, and the note shows that tier', () => {
    const a = list('Game8', { Overall: [['Alpha', 'SS']], DPS: [['Alpha', 'A']] })
    const b = list('Beebom', { DPS: [['Alpha', 'A']], Support: [['Alpha', 'C']] })
    expect(flagged(a, b)).toEqual([])
    const c = list('Beebom', { Support: [['Alpha', 'A']], DPS: [['Alpha', 'C']] })
    expect(flagged(a, c)).toEqual(['1'])
    expect(disagreementNotes([a, c], 0)('1')).toBe('Beebom: C')
    expect(disagreementNotes([a, c], 1)('1')).toBe('Game8: A')
  })
  it('without any shared mode, the best role stands for the whole list', () => {
    const a = list('Game8', {
      DPS: [['Alpha', 'C']],
      Overall: [
        ['Alpha', 'SS'],
        ['Beta', 'S'],
        ['Gamma', 'C']
      ]
    })
    const b = list('Beebom', {
      Tank: [
        ['Alpha', 'B'],
        ['Beta', 'C']
      ],
      Support: [
        ['Alpha', 'A'],
        ['Beta', 'S'],
        ['Gamma', 'S']
      ]
    })
    const c = { ...a, modes: a.modes.slice(1) }
    for (const [x, y] of [
      [a, b],
      [c, b],
      [b, c]
    ])
      expect(flagged(x, y).sort()).toEqual(['1', '3'])
    expect(disagreementNotes([a, b], 0)('1')).toBe('Beebom: A')
    expect(disagreementNotes([a, b], 1)('1')).toBe('Game8: SS')
  })
  it('lists that share modes but rate a character in different ones do not disagree', () => {
    const a = list('Game8', {
      Overall: [['Beta', 'S']],
      Guard: [['Alpha', 'SS']],
      Medic: [['Gamma', 'S']]
    })
    const b = list('Beebom', {
      Overall: [['Alpha', 'C']],
      Guard: [['Beta', 'C']],
      Medic: [
        ['Gamma', 'S'],
        ['Alpha', 'C']
      ]
    })
    expect(flagged(a, b)).toEqual([])
    const guards = list('Game8', { Guard: [['Alpha', 'SS']], Medic: [['Gamma', 'S']] })
    const medics = list('Beebom', { Guard: [['Beta', 'C']], Medic: [['Alpha', 'C']] })
    expect(flagged(guards, medics)).toEqual([])
  })
  it('Honkai Star Rail keeps its 15', () => {
    const fx = (n: string): string => readFileSync(join(__dirname, '../../fixtures/hsr', n), 'utf8')
    const roster = parseCharacters(JSON.parse(fx('characters.json')))
    const lists = [parseGame8Tier(fx('game8-tier.html')), parseBeebomTier(fx('beebom-tier.html'))]
    expect(disagreements(lists.map((l) => resolveTier(l, roster, 'hsr'))).size).toBe(15)
  })
})

describe('tierRows', () => {
  const mode = tl(
    'Game8',
    ['SS', 'S', 'A'],
    [
      ['Alpha', 'A'],
      ['Beta', 'T0'],
      ['Gamma', 'SS'],
      ['Delta', 'A']
    ]
  ).modes[0]
  it('keeps the declared order, drops empty rows and puts unknown labels last', () => {
    expect(tierRows(mode).map((r) => [r.tier, r.entries.map((e) => e.sourceName)])).toEqual([
      ['SS', ['Gamma']],
      ['A', ['Alpha', 'Delta']],
      [OTHER_TIER, ['Beta']]
    ])
  })
})

describe('disagreementNotes', () => {
  const g8 = resolveTier(
    tl(
      'Game8',
      ['SS', 'A'],
      [
        ['Alpha', 'SS'],
        ['Beta', 'A']
      ]
    ),
    chars,
    'hsr'
  )
  const bb = resolveTier(
    tl(
      'Beebom',
      ['SS', 'A'],
      [
        ['Alpha', 'A'],
        ['Beta', 'A']
      ]
    ),
    chars,
    'hsr'
  )
  it('gives the tier of every other list, only for disagreeing characters', () => {
    expect(disagreementNotes([g8, bb], 0)('1')).toBe('Beebom: A')
    expect(disagreementNotes([g8, bb], 1)('1')).toBe('Game8: SS')
    expect(disagreementNotes([g8, bb], 0)('2')).toBeUndefined()
    expect(disagreementNotes([g8], 0)('1')).toBeUndefined()
  })
})

describe('unratedCharacters', () => {
  it('lists characters absent from every tier list', () => {
    const g8 = resolveTier(tl('Game8', ['S'], [['Alpha', 'S']]), chars, 'hsr')
    expect(unratedCharacters(chars, [g8]).map((c) => c.id)).toEqual(['2', '3'])
  })
})
