import { describe, expect, it } from 'vitest'
import { compareTiers } from '../../src/shared/compare'
import { MISSING_NAME } from '../../src/shared/names'
import { disagreements } from '../../src/shared/tiers'
import type { Character, GameId, TierList } from '../../src/shared/types'

const ch = (id: string, name: string): Character => ({
  id,
  game: 'hsr',
  name,
  rarity: 5,
  icon: '',
  art: ''
})
const chars = [
  ch('1', 'Alpha'),
  ch('2', 'Beta'),
  ch('3', 'Gamma'),
  ch('4', 'Delta'),
  ch('5', 'Epsilon')
]
/** modes as { name: { id or unmatched name: tier } } */
const list = (
  source: string,
  modes: Record<string, Record<string, string>>,
  game: GameId = 'hsr'
): TierList => ({
  game,
  source,
  sourceUrl: 'https://x.test',
  modes: Object.entries(modes).map(([mode, tiers]) => ({
    mode,
    tiers: [...new Set(Object.values(tiers))],
    entries: Object.entries(tiers).map(([k, tier]) => {
      const c = chars.find((x) => x.id === k)
      return { characterId: c ? k : null, sourceName: c?.name ?? k, tier }
    })
  }))
})
const brief = (a: TierList, b: TierList, mode?: string): unknown[] =>
  compareTiers(a, b, chars, mode)!.rows.map((r) => [
    r.name,
    r.levels[0]?.tier,
    r.levels[1]?.tier,
    r.gap
  ])

describe('compareTiers', () => {
  it('has one row per character: largest gap first, then the level, then what cannot be compared', () => {
    const a = list('Game8', { Overall: { 1: 'S', 2: 'SS', 3: 'SS', 4: 'A' } })
    const b = list('Beebom', { Overall: { 1: 'S', 2: 'SS', 3: 'C' } })
    expect(brief(a, b)).toEqual([
      ['Gamma', 'SS', 'C', 5],
      ['Beta', 'SS', 'SS', 0],
      ['Alpha', 'S', 'S', 0],
      ['Delta', 'A', undefined, null],
      ['Epsilon', undefined, undefined, null]
    ])
  })

  it('half a level stays half a level: a letter that stands for two of the other source', () => {
    const a = list('Game8', { Overall: { 1: 'S+', 2: 'S', 3: 'B' } }, 'ef')
    const b = list('PocketGamer', { Overall: { 1: 'S', 2: 'S', 3: 'S' } }, 'ef')
    expect(brief(a, b).slice(0, 3)).toEqual([
      ['Gamma', 'B', 'S', 2.5],
      ['Alpha', 'S+', 'S', 0.5],
      ['Beta', 'S', 'S', 0.5]
    ])
  })

  it('a character the sources rate in different modes is shown with them and not compared', () => {
    const a = list('PocketGamer', { Guard: { 1: 'S', 2: 'A' }, Caster: { 3: 'S' } }, 'ak')
    const b = list('Pocket Tactics', { Guard: { 1: 'B' }, Caster: { 2: 'S', 3: 'S' } }, 'ak')
    const beta = compareTiers(a, b, chars)!.rows.find((r) => r.name === 'Beta')!
    expect(beta.gap).toBeNull()
    expect(beta.levels.map((l) => [l?.tier, l?.mode])).toEqual([
      ['A', 'Guard'],
      ['S', 'Caster']
    ])
  })

  it('offers the shared modes when there are several, and one mode has its own rows', () => {
    const a = list(
      'PocketGamer',
      { Guard: { 1: 'S', 2: 'A' }, Caster: { 3: 'S' }, Medic: { 4: 'S' } },
      'ak'
    )
    const b = list('Pocket Tactics', { Guard: { 1: 'B' }, Caster: { 3: 'S' } }, 'ak')
    expect(compareTiers(a, b, chars)!.modes).toEqual(['Guard', 'Caster'])
    expect(brief(a, b, 'Guard')).toEqual([
      ['Alpha', 'S', 'B', 1],
      ['Beta', 'A', undefined, null]
    ])
  })

  it('a mode only one source has is named beside the level', () => {
    const a = list('Game8', { Overall: { 1: 'S' }, DPS: { 2: 'S' } })
    const b = list('Beebom', { Overall: { 1: 'S', 2: 'S' } })
    const { modes, rows } = compareTiers(a, b, chars)!
    expect(modes).toEqual([])
    expect(rows.find((r) => r.name === 'Beta')).toMatchObject({
      gap: null,
      levels: [{ tier: 'S', mode: 'DPS' }, { tier: 'S' }]
    })
    expect(rows.find((r) => r.name === 'Alpha')!.levels.map((l) => l?.mode)).toEqual([
      undefined,
      undefined
    ])
  })

  it('lists without a mode in common are compared as a whole, like the labels, naming the role', () => {
    const a = list('Game8', { Overall: { 1: 'SS' } }, 'ef')
    const b = list('PocketGamer', { DPS: { 1: 'A' }, Tank: { 2: 'S' } }, 'ef')
    const { whole, rows } = compareTiers(a, b, chars)!
    expect(whole).toBe(true)
    expect(rows[0]).toMatchObject({
      name: 'Alpha',
      gap: 3,
      levels: [{ tier: 'SS' }, { tier: 'A', mode: 'DPS' }]
    })
  })

  it('names the app could not match stay, together only when both sources write the same', () => {
    const a = list('Game8', { Overall: { 1: 'S', 'New One': 'S', Other: 'A' } })
    const b = list('Beebom', { Overall: { 1: 'S', 'new one': 'S' } })
    const rows = compareTiers(a, b, chars)!.rows.filter((r) => !r.character)
    expect(rows.map((r) => [r.name, r.levels[0]?.tier, r.levels[1]?.tier])).toEqual([
      ['New One', 'S', 'S'],
      ['Other', 'A', undefined]
    ])
  })

  it('a level that is not on the scale is shown and not compared', () => {
    const a = list('Game8', { Overall: { 1: 'Z', 2: 'S' } })
    const b = list('Beebom', { Overall: { 1: 'S', 2: 'S' } })
    expect(brief(a, b)[1]).toEqual(['Alpha', 'Z', 'S', null])
  })

  const pair = (
    game: GameId,
    x: string,
    y: string,
    tiers: [string, string]
  ): ReturnType<typeof compareTiers> =>
    compareTiers(
      list(x, { Overall: { 1: tiers[0] } }, game),
      list(y, { Overall: { 1: tiers[1] } }, game),
      chars
    )

  it.each([
    [
      'ak',
      'PocketGamer',
      'Pocket Tactics',
      ['S', 'S'],
      "Gacha Hub treats Pocket Tactics as stricter: its SS counts as higher than PocketGamer's SS, its S as SS, its A as S, its B as A, its C as B, its D as C."
    ],
    [
      'ak',
      'Pocket Tactics',
      'PocketGamer',
      ['S', 'S'],
      "Gacha Hub treats Pocket Tactics as stricter: its SS counts as higher than PocketGamer's SS, its S as SS, its A as S, its B as A, its C as B, its D as C."
    ],
    [
      'zzz',
      'Game8',
      'Pocket Tactics',
      ['T0', 'SS'],
      "Gacha Hub counts Pocket Tactics' SS as Game8's T0, its S as T1+, its A as T1, its B as T2, its C as T3. Game8's T4 counts as lower than Pocket Tactics' C."
    ],
    [
      'sp',
      'Game8',
      'PocketGamer',
      ['SS', 'S+'],
      "Gacha Hub counts PocketGamer's S+ as Game8's SS."
    ],
    [
      'ef',
      'Game8',
      'PocketGamer',
      ['S', 'S'],
      "Gacha Hub counts PocketGamer's S+ as Game8's SS, its S as S+ or S."
    ],
    [
      'czn',
      'Game8',
      'PocketGamer',
      ['S', 'S'],
      "Gacha Hub counts PocketGamer's S as Game8's S+, its A as S or A. Game8's SS counts as higher than PocketGamer's S."
    ],
    [
      'hsr',
      'Game8',
      'Beebom',
      ['S', 'S'],
      "Gacha Hub counts Game8's S+ as between Beebom's SS and S."
    ]
  ] as const)(
    '%s: %s and %s, only the labels that differ are explained',
    (game, x, y, tiers, line) => {
      expect(pair(game, x, y, [...tiers])!.scale).toBe(line)
    }
  )

  it.each([
    ['ak', 'PocketGamer', 'Pocket Tactics', 'S', 'S', 1, 'Pocket Tactics is stricter'],
    ['ak', 'PocketGamer', 'Pocket Tactics', 'S', 'A', 0, 'Pocket Tactics is stricter'],
    ['zzz', 'Game8', 'Pocket Tactics', 'T0', 'SS', 0, "Pocket Tactics' SS counts as T0"],
    ['sp', 'Game8', 'PocketGamer', 'SS', 'S+', 0, "PocketGamer's S+ counts as SS"],
    ['ef', 'Game8', 'PocketGamer', 'S', 'S', 0.5, "PocketGamer's S counts as S+ or S"],
    ['czn', 'Game8', 'PocketGamer', 'S', 'B', 2, undefined],
    ['hsr', 'Game8', 'Beebom', 'S+', 'S', 1, undefined],
    ['hsr', 'Game8', 'Beebom', 'S', 'S', 0, undefined]
  ] as const)(
    '%s: the row %s / %s, %s / %s is %s apart and says why',
    (game, x, y, p, q, gap, why) => {
      expect(pair(game, x, y, [p, q])!.rows[0]).toMatchObject({ name: 'Alpha', gap })
      expect(pair(game, x, y, [p, q])!.rows[0].why).toBe(why)
    }
  )

  it('entries without a name are never taken for each other', () => {
    const a = list('Game8', { Overall: { 1: 'S' } })
    const b = list('Beebom', { Overall: { 1: 'S' } })
    const nameless = { characterId: null, sourceName: MISSING_NAME, tier: 'A' }
    a.modes[0].entries.push(nameless, { ...nameless, tier: 'B' })
    b.modes[0].entries.push(nameless)
    const rows = compareTiers(a, b, chars)!.rows.filter((r) => r.name === MISSING_NAME)
    expect(rows.map((r) => [r.levels[0]?.tier, r.levels[1]?.tier, r.gap])).toEqual([
      ['A', undefined, null],
      [undefined, 'A', null],
      ['B', undefined, null]
    ])
    expect(new Set(rows.map((r) => r.id)).size).toBe(3)
  })

  it('names in another script stay apart, and together when both sources write the same', () => {
    const a = list('Game8', { Overall: { 1: 'S', 流萤: 'S', 黄泉: 'A' } })
    const b = list('Beebom', { Overall: { 1: 'S', 流萤: 'S' } })
    const rows = compareTiers(a, b, chars)!.rows.filter((r) => !r.character)
    expect(rows.map((r) => [r.name, r.gap])).toEqual([
      ['流萤', 0],
      ['黄泉', null]
    ])
  })

  it('a character that is not compared shows its best role, by the scale and not by the order of the page', () => {
    const a = list('Game8', { Overall: { 1: 'S' }, DPS: { 2: 'B' }, Stun: { 2: 'S' } })
    const b = list('Beebom', { Overall: { 1: 'S' } })
    expect(compareTiers(a, b, chars)!.rows.find((r) => r.name === 'Beta')!.levels[0]).toEqual({
      tier: 'S',
      mode: 'Stun'
    })
  })

  it('names the mode when a list rates the character in more than one', () => {
    const a = list('PocketGamer', { Guard: { 1: 'S', 2: 'S' }, Caster: { 1: 'A' } }, 'ak')
    const b = list('Pocket Tactics', { Guard: { 1: 'S', 2: 'S' } }, 'ak')
    const { rows } = compareTiers(a, b, chars)!
    expect(rows.find((r) => r.name === 'Alpha')!.levels).toEqual([
      { tier: 'S', mode: 'Guard' },
      { tier: 'S' }
    ])
    expect(rows.find((r) => r.name === 'Beta')!.levels).toEqual([{ tier: 'S' }, { tier: 'S' }])
  })

  it('is null when no character can be compared', () => {
    expect(
      compareTiers(
        list('Game8', { Overall: { 1: 'S' } }),
        list('Beebom', { Overall: { 2: 'S' } }),
        chars
      )
    ).toBeNull()
    expect(
      compareTiers(
        list('Unknown', { Overall: { 1: 'S' } }),
        list('Beebom', { Overall: { 1: 'S' } }),
        chars
      )
    ).toBeNull()
  })

  it('marks the same characters as the labels in the tier list', () => {
    const a = list('Game8', { Overall: { 1: 'SS', 2: 'S', 3: 'A' }, DPS: { 4: 'SS' } })
    const b = list('Beebom', { Overall: { 1: 'A', 2: 'A', 3: 'D', 4: 'D' } })
    const apart = compareTiers(a, b, chars)!.rows.filter((r) => r.gap !== null && r.gap >= 2)
    expect(new Set(apart.map((r) => r.id))).toEqual(disagreements([a, b]))
  })
})
