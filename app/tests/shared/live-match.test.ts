import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { unpack } from '../../src/main/faces'
import { readRow } from '../../src/renderer/src/read-game'
import { EMPTY_FIELD, look, type Row } from '../../src/shared/field'
import { findStages } from '../../src/shared/find-stage'
import type { StageDetail, StageIndex, SquadStep } from '../../src/shared/guides'
import {
  beginAgain,
  follow,
  isOver,
  lookAt,
  NEW_MATCH,
  type Match
} from '../../src/shared/live-match'
import { isFollowed, moveBy, nextStep, waitsFor } from '../../src/shared/live-plan'
import { nameCard, SIDE, type Card, type CardState } from '../../src/shared/read-cards'
import { suggest } from '../../src/shared/suggest'
import type { Character } from '../../src/shared/types'

const root = join(__dirname, '../..')
const unzip = (file: string): unknown =>
  JSON.parse(gunzipSync(readFileSync(join(root, file))).toString('utf8'))
const faces = unpack(unzip('src/main/data/ak-faces.json.gz') as Parameters<typeof unpack>[0])
/** PR-B-1 played by hand on 25 December 2026: the cards of the row in every third picture, from the right. */
const looks = unzip('fixtures/ak/cards.json.gz') as {
  n: number
  kills: number | null
  total: number | null
  dp: number | null
  cards: string[]
}[]
const print = (b64: string): { rgb: Uint8Array; solid: Uint8Array } => ({
  rgb: new Uint8Array(Buffer.from(b64, 'base64')),
  solid: new Uint8Array(SIDE * SIDE).fill(1)
})
const short = (id: string): string => id.split('_')[2]

describe('a match really played', () => {
  it('names every operator among all the outfits of the game, a summer one included', () => {
    const { cards } = looks[1]
    const row = cards.map((c) => nameCard(print(c), faces))
    expect(row.reverse().map((c) => c && `${short(c.id)} ${c.state}`)).toEqual([
      'myrtle ready',
      'vigna ready',
      'ansel dear',
      'cello dear',
      'sunbr dear',
      'kalts2 dear',
      'amiya dear',
      'svrash dear',
      'surtr dear',
      'logos dear',
      'crow dear',
      'wisdel dear'
    ])
  })
  it('knows who went on the field and who left it, in order', () => {
    let field = EMPTY_FIELD
    const events: string[] = []
    const team = new Set<string>()
    for (const { cards, dp } of looks) {
      const prints = cards.map(print)
      const row = readRow((place) => prints[place], 12, faces, team, true)
      for (const c of row) if (c) team.add(c.id)
      // the same picture for as long as there is to the next one
      for (let i = 0; i < 3; i++) {
        const next = look(field, row, dp)
        field = next.field
        for (const e of next.events) events.push((e.what === 'left' ? '-' : '+') + short(e.id))
      }
    }
    expect(team.size).toBe(12)
    expect(events).toEqual([
      '+myrtle',
      '+vigna',
      '+svrash',
      '+crow',
      '+wisdel',
      '+cello',
      '-vigna',
      '+sunbr',
      '-myrtle',
      '+surtr',
      '-cello',
      '+kalts2',
      '+ansel',
      '-ansel',
      '+amiya',
      '-amiya',
      '+logos',
      '+vigna',
      '-surtr'
    ])
  })
})

const row = (...cards: (string | null)[]): Row =>
  cards
    .map((c): Card | null => {
      if (c === null) return null
      const [id, state = 'ready'] = c.split(' ')
      return { id, state: state as CardState }
    })
    .reverse()

describe('following a squad', () => {
  const steps: SquadStep[] = [
    { do: 'deploy', name: 'a', at: [1, 1], facing: 'left' },
    { do: 'skill', name: 'a' },
    { do: 'deploy', name: 'b', at: [2, 1], kills: 5 },
    { do: 'retreat', name: 'a', kills: 9 },
    { do: 'deploy', name: 'x' },
    { do: 'deploy', name: 'c' }
  ]
  const plan = { steps, who: ['a', 'a', 'b', 'a', undefined, 'c'] }
  const see = (m: Match, kills: number, dp: number, ...cards: (string | null)[]): Match => {
    const reading = { kills, total: 20, dp }
    return lookAt(lookAt(m, reading, row(...cards)), reading, row(...cards))
  }
  const begun = (): Match => follow(see(NEW_MATCH, 0, 10, 'a', 'b dear', 'c dear'), plan)
  const at = (m: Match): number => nextStep(plan, m.progress)

  it('moves on with what is seen, and remembers where they stand', () => {
    let m = begun()
    expect(at(m)).toBe(0)
    m = see(m, 0, 2, 'b dear', 'c dear')
    expect(at(m)).toBe(1)
    expect([...m.placed]).toEqual([['a', [1, 1]]])
    // the skill is not seen: after a while the next step is shown
    for (let i = 0; i < 8; i++) m = see(m, 3, 5, 'b dear', 'c dear')
    expect(at(m)).toBe(2)
    const s = { kills: 3, dp: 5, hand: m.field.hand, out: m.field.out }
    expect(waitsFor(plan, 2, s)).toEqual({ kills: 5, card: 'dear' })
    m = see(m, 9, 30, 'b', 'c')
    m = see(m, 9, 12, 'c')
    expect(at(m)).toBe(3)
    m = see(m, 9, 16, 'a cooling', 'c')
    // nobody can do the step of x
    expect(at(m)).toBe(5)
    m = see(m, 10, 2, 'a cooling')
    expect(isOver(m)).toBe(true)
  })
  it('takes them in another order, and asks again for who fell', () => {
    let m = see(begun(), 1, 30, 'a', 'b', 'c')
    m = see(m, 1, 12, 'a', 'c')
    expect(at(m)).toBe(0)
    m = see(m, 2, 2, 'c')
    expect(at(m)).toBe(3)
    // too early for the retreat of a: it fell
    m = see(m, 4, 2, 'a cooling', 'c dear')
    expect(at(m)).toBe(0)
  })
  it('a covered card is still in the hand, and a new stage begins from nothing', () => {
    let m = see(begun(), 0, 10, 'a', null, 'c')
    for (let i = 0; i < 20; i++) m = see(m, 0, 10, 'a', null, 'c')
    expect(m.field.out.size).toBe(0)
    // the first of the row has nobody after it: the points tell
    m = see(m, 0, 11, null, 'b', 'c')
    expect(m.field.out.size).toBe(0)
    m = see(m, 7, 3, 'b', 'c')
    expect([...m.field.out]).toEqual(['a'])
    const again = see(m, 0, 10, 'a', 'b', 'c')
    expect(again).toMatchObject({ round: 1, plan: null })
    expect(again.field.out.size).toBe(0)
    expect(beginAgain(m).placed.size).toBe(0)
  })
  it('goes by hand too, and is left when the field is of others', () => {
    const { progress } = begun()
    const forth = moveBy(plan, moveBy(plan, progress, 1), 1)
    expect(nextStep(plan, forth)).toBe(2)
    expect(nextStep(plan, moveBy(plan, forth, -1))).toBe(1)
    expect(isFollowed(plan, new Set(['a', 'y', 'z']))).toBe(true)
    expect(isFollowed(plan, new Set(['w', 'y', 'z']))).toBe(false)
  })
})

describe('advice without a squad', () => {
  const op = (id: string, path: string, rarity = 5): Character => ({
    id,
    game: 'ak',
    name: id,
    path,
    rarity,
    icon: '',
    art: ''
  })
  const detail: StageDetail = {
    // the enemies come from the right, along the middle
    map: ['hhhhhh', 'ElllLS', 'HHHHHH'],
    limit: 3,
    life: 3,
    dp: 10,
    enemies: [{ id: 'fly', level: 0, count: 1 }],
    routes: [
      {
        parts: [
          [
            [5, 1],
            [0, 1]
          ]
        ],
        enemies: ['fly']
      }
    ],
    arrivals: [{ id: 'fly', after: 20 }]
  }
  const index = { groups: [], items: {}, units: {}, enemies: { fly: { flying: true } } }
  const ask = (
    kills: number,
    hand: [Character, CardState][],
    out: Character[] = [],
    taken: [number, number][] = [],
    known: StageDetail | null = detail
  ): ReturnType<typeof suggest> =>
    suggest({
      detail: known,
      index: index as unknown as StageIndex,
      kills,
      hand: hand.map(([character, state]) => ({ character, state })),
      out,
      taken
    })
  const [van, def, snipe, medic] = [
    op('van', 'Vanguard'),
    op('def', 'Defender'),
    op('snipe', 'Sniper'),
    op('medic', 'Medic')
  ]
  const hand: [Character, CardState][] = [
    [van, 'ready'],
    [snipe, 'dear'],
    [medic, 'dear'],
    [def, 'dear']
  ]
  it('first who brings points, on the way and looking at who comes', () => {
    expect(ask(0, hand)).toMatchObject({ character: van, at: [1, 1], facing: 'right' })
  })
  it('then who blocks; a sniper goes before when flying enemies are near', () => {
    expect(ask(2, hand.slice(1), [van], [[1, 1]])).toMatchObject({ character: def, at: [2, 1] })
    const near = ask(14, hand.slice(1), [van], [[1, 1]])
    expect(near).toMatchObject({ character: snipe })
    expect(near?.at?.[1]).toBe(0)
  })
  it('nobody who is not back yet, nobody over the limit, no tile on a map it does not know', () => {
    expect(ask(2, [[def, 'cooling']], [van])).toBeNull()
    expect(ask(2, hand, [van, def, medic])).toBeNull()
    expect(ask(0, hand, [], [], null)).toEqual({
      character: van,
      state: 'ready',
      why: 'Cheap, and it brings points'
    })
  })
})

it('finds the stage in the words read from the screen', () => {
  const stage = (id: string, code: string, name: string): object => ({ id, code, name })
  const index = {
    groups: [
      {
        stages: [
          stage('p1', 'PR-B-1', 'Interference'),
          stage('l4', 'LS-4', 'Special Operations Drill'),
          stage('l5', 'LS-5', 'Tactical Drill'),
          stage('m', '1-7', 'Thorns'),
          stage('t', '10-7', 'Thorns'),
          stage('s', 'R8-1', 'Same Name'),
          stage('h', 'R8-1', 'Same Name')
        ]
      }
    ]
  } as unknown as StageIndex
  const find = (text: string): string[] => findStages(text, index).map((s) => s.id)
  expect(find('PR-B-1\nInterference')).toEqual(['p1'])
  expect(find('. BE erelS— 4 i\nSpecial Operations Drill\n) ,')).toEqual(['l4'])
  expect(find('1-7\nThorns')).toEqual(['m'])
  expect(find('10-7\nThorns')).toEqual(['t'])
  // two stages have this name, and the code was not read
  expect(find('Thorns')).toEqual([])
  expect(find('R8-1\nSame Name')).toEqual(['s', 'h'])
  expect(find('10-00 LisT|\nA')).toEqual([])
  expect(find('')).toEqual([])
})
