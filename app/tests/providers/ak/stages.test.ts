import { describe, expect, it } from 'vitest'
import { levelUrls } from '../../../src/main/providers/ak/stages'
import {
  parseStages,
  plain,
  readEnemies,
  readGroups,
  readUnits
} from '../../../src/main/providers/ak/parse-stages'
import { parseLevel } from '../../../src/main/providers/ak/parse-level'
import { findWay } from '../../../src/main/providers/ak/routes'
import { parseMaterials } from '../../../src/main/providers/ak/materials-penguin'
import { parseSquads, parseSteps, squadsUrl } from '../../../src/main/providers/ak/parse-squads'

const stage = (stageId: string, zoneId: string, over: object = {}): object => ({
  stageId,
  zoneId,
  code: stageId.slice(-3),
  levelId: `Obt/Main/level_${stageId}`,
  name: 'Name',
  description: 'Text',
  stageType: 'MAIN',
  ...over
})
const seconds = (iso: string): number => Date.parse(iso) / 1000
const run = (id: string, start: string, end: string, over: object = {}): object => ({
  id,
  name: id,
  type: 'TYPE_ACT9D0',
  displayType: 'SIDESTORY',
  startTime: seconds(start),
  endTime: seconds(end),
  ...over
})

describe('readGroups', () => {
  const groups = readGroups({
    stages: {
      stages: Object.fromEntries(
        [
          stage('main_01-01', 'main_1', { hardStagedId: 'main_01-01#f#', diffGroup: 'NORMAL' }),
          stage('main_01-01#f#', 'main_1', { description: 'Challenge Condition:\\nNo Medics' }),
          stage('st_01-02', 'main_1', { isStoryOnly: true }),
          stage('act1_01', 'act1_zone1', { stageType: 'ACTIVITY' }),
          stage('act2_01', 'main_1', { stageType: 'ACTIVITY' }),
          stage('wk_gold_1', 'weekly_1'),
          stage('camp_01', 'camp_zone_1')
        ].map((s) => [(s as { stageId: string }).stageId, s])
      )
    },
    zones: {
      zones: {
        main_1: { zoneID: 'main_1', type: 'MAINLINE', zoneIndex: 1, zoneNameSecond: 'Evil Time' },
        weekly_1: { zoneID: 'weekly_1', type: 'WEEKLY', zoneNameSecond: 'Cargo' },
        camp_zone_1: { zoneID: 'camp_zone_1', type: 'CAMPAIGN' }
      },
      weeklyAdditionInfo: { weekly_1: { daysOfWeek: [2, 4] } }
    },
    activities: {
      basicInfo: {
        act1: run('act1', '2026-01-01T00:00:00Z', '2026-01-10T00:00:00Z'),
        act2: run('act2', '2020-01-01T00:00:00Z', '2020-01-10T00:00:00Z', {
          displayType: 'MINISTORY'
        }),
        login: run('login', '2026-01-01T00:00:00Z', '2026-01-10T00:00:00Z')
      },
      zoneToActivity: { act1_zone1: 'act1' }
    },
    permanent: {}
  })

  it('sorts stages into campaign, events, Annihilation and supplies', () => {
    expect(groups.map((g) => [g.kind, g.label, g.stages.map((s) => s.id)])).toEqual([
      // neither the story nor the Challenge Mode is a stage of its own
      ['campaign', 'Episode 1', ['main_01-01']],
      ['event', 'Side Story', ['act1_01']],
      // the first small events are filed under an episode
      ['event', 'Vignette', ['act2_01']],
      ['annihilation', 'Weekly Orundum', ['camp_01']],
      ['supplies', 'Supplies', ['wk_gold_1']]
    ])
    expect(groups[4].days).toEqual([2, 4])
    expect(groups[1].runs).toEqual([
      { start: '2026-01-01T00:00:00.000Z', end: '2026-01-10T00:00:00.000Z' }
    ])
  })
  it('a stage has its mode and what Challenge Mode asks', () => {
    expect(groups[0].stages[0]).toMatchObject({
      mode: 'Standard',
      challenge: 'No Medics',
      path: 'obt/main/level_main_01-01'
    })
  })
})

it('parseStages throws when much is missing', () => {
  expect(() => parseStages(() => ({}))).toThrow(/0 campaign, expected at least 13/)
})

it('plain takes the colour marks away', () => {
  expect(plain('<@lv.item><Stun Generator></> Pay\\nmore')).toBe('Stun Generator: Pay\nmore')
})

it('an enemy level takes what it does not say from the first one', () => {
  const is = (m_value: unknown): object => ({ m_defined: true, m_value })
  const no = { m_defined: false, m_value: 0 }
  const enemies = readEnemies(
    { enemyData: { e1: { name: 'Bug', enemyLevel: 'ELITE', damageType: ['MAGIC'] } } },
    {
      enemies: {
        e1: [
          {
            level: 0,
            enemyData: {
              motion: is('FLY'),
              attributes: { maxHp: is(10), atk: is(5), def: is(1), magicResistance: is(0) }
            }
          },
          {
            level: 1,
            enemyData: { attributes: { maxHp: is(20), atk: no, def: no, magicResistance: no } }
          }
        ]
      }
    }
  )
  expect(enemies.e1).toMatchObject({ name: 'Bug', kind: 'elite', flying: true, arts: true })
  expect(enemies.e1.levels[1]).toEqual({ hp: 20, atk: 5, def: 1, res: 0 })
})

it('an operator goes before a unit with the same Chinese name', () => {
  expect(
    readUnits(
      { char_1: { name: 'Mountain' } },
      {
        token_1: { name: '山', appellation: 'Rock' },
        char_1: { name: '山', appellation: 'Mountain' },
        char_2: { name: '新', appellation: 'Not Global Yet' }
      }
    )
  ).toEqual({
    山: { id: 'char_1', name: 'Mountain' },
    新: { id: 'char_2', name: 'Not Global Yet' }
  })
})

describe('levelUrls', () => {
  it('looks in the archive when the game dropped the file', () => {
    const urls = levelUrls('activities/act1/level_act1_01').map((u) => u.url)
    expect(urls).toHaveLength(2)
    for (const u of urls) expect(u).toMatch(/\/activities\/act1\/level_act1_01\.json$/)
  })
  it('uses the Standard file for the Story version, and says it', () => {
    expect(levelUrls('obt/main/level_easy_10-06')).toEqual([
      { url: expect.stringMatching(/level_main_10-06\.json$/), standard: true }
    ])
  })
  it('refuses a path that leads elsewhere', () => {
    expect(() => levelUrls('../secret')).toThrow(/invalid level path/)
    expect(() => levelUrls('a?b')).toThrow(/invalid level path/)
  })
})

describe('parseLevel', () => {
  const tiles = [
    { tileKey: 'tile_start', heightType: 'LOWLAND', buildableType: 'NONE' },
    { tileKey: 'tile_road', heightType: 'LOWLAND', buildableType: 'MELEE' },
    { tileKey: 'tile_wall', heightType: 'HIGHLAND', buildableType: 'RANGED' },
    { tileKey: 'tile_end', heightType: 'HIGHLAND', buildableType: 'NONE' }
  ]
  const spawn = (key: string, count: number, over: object = {}): object => ({
    actionType: 'SPAWN',
    key,
    count,
    ...over
  })
  const level = (map: unknown): object => ({
    options: { characterLimit: 8, maxLifePoint: 3, initialCost: 10 },
    mapData: { map, tiles },
    waves: [
      {
        fragments: [
          { actions: [spawn('e1', 2), spawn('e2', 1, { hiddenGroup: 'x' })] },
          { actions: [spawn('e1', 3), { actionType: 'STORY', key: 'e3', count: 1 }] }
        ]
      }
    ],
    enemyDbRefs: [
      { useDb: true, id: 'e1', level: 1 },
      { useDb: true, id: 'e2', level: 0 },
      { useDb: true, id: 'e3', level: 0 }
    ]
  })
  it('reads the map from the top, the limits, and counts the enemies', () => {
    expect(
      parseLevel(
        level([
          [2, 2],
          [0, 3]
        ])
      )
    ).toEqual({
      map: ['hh', 'SE'],
      limit: 8,
      arrivals: [{ id: 'e1', after: 0 }],
      life: 3,
      dp: 10,
      routes: [],
      // one that comes only under a condition counts 0
      enemies: [
        { id: 'e1', level: 1, count: 5 },
        { id: 'e2', level: 0, count: 0 }
      ]
    })
  })
  it('reads the map of older files, one list with its size', () => {
    const old = { row_size: 2, column_size: 2, matrix_data: [2, 1, 0, 3] }
    expect(parseLevel(level(old)).map).toEqual(['hl', 'SE'])
  })
  it('refuses what is no level', () => {
    expect(() => parseLevel({ error: 1 })).toThrow(/not a level file/)
  })
})

describe('the ways of the enemies', () => {
  const open = (rows: string[]): boolean[][] => rows.map((r) => [...r].map((c) => c === '.'))

  it('go around what is closed, without cutting corners, and turn only where needed', () => {
    const map = open(['...', '.#.', '.#.'])
    expect(findWay(map, [0, 2], [2, 2], false)).toEqual([
      [0, 0],
      [2, 0],
      [2, 2]
    ])
    expect(findWay(open(['...', '...', '...']), [0, 0], [2, 2], false)).toEqual([[2, 2]])
  })
  it('are straight for those that fly and where there is no way through', () => {
    const map = open(['.#.'])
    expect(findWay(map, [0, 0], [2, 0], true)).toEqual([[2, 0]])
    expect(findWay(map, [0, 0], [2, 0], false)).toEqual([[2, 0]])
    expect(findWay(map, [0, 0], [0, 0], false)).toEqual([])
  })
  it('are read from the level: rows from the bottom, each way once with all its enemies', () => {
    const at = (col: number, row: number): object => ({ col, row })
    const spawn = (key: string, routeIndex: number): object => ({
      actionType: 'SPAWN',
      key,
      count: 1,
      routeIndex
    })
    const detail = parseLevel({
      options: {},
      mapData: {
        map: [
          [0, 0, 0],
          [0, 1, 0]
        ],
        tiles: [
          { tileKey: 'tile_road', passableMask: 'ALL' },
          { tileKey: 'tile_wall', passableMask: 'FLY_ONLY' }
        ]
      },
      routes: [
        { motionMode: 'WALK', startPosition: at(0, 0), endPosition: at(2, 0), checkpoints: null },
        {
          motionMode: 'FLY',
          startPosition: at(0, 0),
          endPosition: at(2, 1),
          checkpoints: [
            { type: 'MOVE', position: at(1, 0) },
            { type: 'DISAPPEAR' },
            { type: 'APPEAR_AT_POS', position: at(2, 0) }
          ]
        },
        null
      ],
      waves: [{ fragments: [{ actions: [spawn('a', 0), spawn('b', 0), spawn('own', 1)] }] }],
      enemyDbRefs: [{ useDb: false, id: 'own', overwrittenData: { prefabKey: { m_value: 'c' } } }]
    })
    expect(detail.routes).toEqual([
      {
        parts: [
          [
            [0, 1],
            [0, 0],
            [2, 0],
            [2, 1]
          ]
        ],
        enemies: ['a', 'b']
      },
      {
        flying: true,
        parts: [
          [
            [0, 1],
            [1, 1]
          ],
          [
            [2, 1],
            [2, 0]
          ]
        ],
        enemies: ['c']
      }
    ])
  })
})

describe('squads', () => {
  const entry = (id: number, stageName: string, like: number, dislike: number): object => ({
    id,
    uploader: 'someone',
    upload_time: '2026-05-01T12:00:00',
    like,
    dislike,
    content: JSON.stringify({
      stage_name: stageName,
      difficulty: 3,
      opers: [{ name: '山', skill: 2, requirements: { elite: 2, level: 60 } }]
    })
  })
  const answer = (...data: object[]): object => ({ status_code: 200, data: { data } })

  it('keeps those of exactly this stage, the most trusted first', () => {
    const squads = parseSquads(
      answer(
        entry(1, 'main_01-01', 1, 0),
        entry(2, 'main_01-01', 95, 5),
        entry(3, 'main_01-010', 500, 0),
        entry(4, 'main_01-01', 2, 9),
        { id: 5, content: 'broken' }
      ),
      'main_01-01'
    )
    expect(squads.map((s) => s.id)).toEqual([2, 1])
    expect(squads[0]).toMatchObject({
      challenge: 'also',
      uploaded: '2026-05-01T04:00:00.000Z',
      operators: [{ name: '山', skill: 2, elite: 2, level: 60 }]
    })
  })
  it('none is an answer, a different format is not', () => {
    expect(parseSquads(answer(), 'main_01-01')).toEqual([])
    expect(() => parseSquads({ data: null }, 'main_01-01')).toThrow(/no list of squads/)
  })
  it('asks for one stage only', () => {
    expect(new URL(squadsUrl('a&b')).searchParams.get('levelKeyword')).toBe('a&b')
  })
  it('reads the steps in both languages and skips those about the speed', () => {
    const content = JSON.stringify({
      actions: [
        { type: 'SpeedUp' },
        { type: 'Deploy', name: '山', location: [3, 1], direction: 'Left', costs: 12 },
        { name: '山', location: [2, 1], direction: '上' },
        { type: '技能', name: '山', kills: 4 },
        { type: 'Retreat', location: [3, 1] }
      ]
    })
    expect(parseSteps({ data: { content } })).toEqual([
      { do: 'deploy', name: '山', at: [3, 1], facing: 'left', dp: 12 },
      { do: 'deploy', name: '山', at: [2, 1], facing: 'up' },
      { do: 'skill', name: '山', kills: 4 },
      { do: 'retreat', name: '', at: [3, 1] }
    ])
    expect(() => parseSteps({ data: {} })).toThrow(/no steps/)
  })
})

describe('parseMaterials', () => {
  const items = Array.from({ length: 30 }, (_, i) => ({
    itemId: `m${i}`,
    itemType: 'MATERIAL',
    rarity: 2,
    sortId: i,
    name_i18n: { en: `Material ${i}` }
  }))
  const stages = [
    { stageId: 'cheap', code: '1-1', apCost: 6 },
    { stageId: 'dear_perm', code: '9-9', apCost: 21 },
    { stageId: 'free', code: 'X', apCost: 0 }
  ]
  const drop = (stageId: string, itemId: string, times: number, quantity: number): object => ({
    stageId,
    itemId,
    times,
    quantity
  })
  const all = items.map((i) => drop('cheap', i.itemId, 1000, 500))

  it('puts first the stage that costs least for one item', () => {
    const guide = parseMaterials(
      {
        matrix: [
          drop('dear_perm', 'm0', 1000, 3000),
          drop('free', 'm0', 1000, 9000),
          drop('dear_perm', 'm1', 99, 9000),
          drop('gone', 'm1', 1000, 9000),
          ...all
        ]
      },
      stages,
      items
    )
    expect(guide.items[0]).toEqual({
      id: 'm0',
      name: 'Material 0',
      tier: 3,
      stages: [
        { stageId: 'dear', code: '9-9', sanity: 21, rate: 3, runs: 1000 },
        { stageId: 'cheap', code: '1-1', sanity: 6, rate: 0.5, runs: 1000 }
      ]
    })
    // too few runs, or a stage that is closed
    expect(guide.items[1].stages.map((s) => s.stageId)).toEqual(['cheap'])
  })
  it('throws when most are missing', () => {
    expect(() => parseMaterials({ matrix: all.slice(0, 5) }, stages, items)).toThrow(
      /5 materials, expected at least 30/
    )
  })
})

it('a squad keeps the names its steps use for the groups', () => {
  const content = JSON.stringify({
    stage_name: 'main_01-07',
    opers: [{ name: '桃金娘' }],
    groups: [
      { name: 'empty', opers: [] },
      { name: '重装', opers: [{ name: '塞雷娅' }] }
    ]
  })
  const [squad] = parseSquads(
    { data: { data: [{ id: 1, like: 3, dislike: 0, content }] } },
    'main_01-07'
  )
  expect(squad).toMatchObject({ groupNames: ['重装'], choices: [[{ name: '塞雷娅' }]] })
})

it('what a step about the speed waits for goes to the next step', () => {
  const content = JSON.stringify({
    actions: [
      { type: 'Deploy', name: '芬', location: [1, 2] },
      { type: 'SpeedUp', kills: 23, costs: 14 },
      { type: 'Retreat', name: '芬' },
      { type: 'Deploy', name: '黑角', location: [1, 2] }
    ]
  })
  expect(parseSteps({ data: { content } })).toEqual([
    { do: 'deploy', name: '芬', at: [1, 2] },
    { do: 'retreat', name: '芬', kills: 23, dp: 14 },
    { do: 'deploy', name: '黑角', at: [1, 2] }
  ])
})

it('says how many enemies come before each new kind', () => {
  const spawn = (key: string, count: number, preDelay: number, over = {}): object => ({
    actionType: 'SPAWN',
    key,
    count,
    preDelay,
    interval: 2,
    ...over
  })
  const { arrivals } = parseLevel({
    mapData: {},
    waves: [
      {
        fragments: [
          // the second kind comes while the first is still coming
          { actions: [spawn('a', 5, 0), spawn('b', 1, 4), spawn('c', 1, 9, { hiddenGroup: 'x' })] },
          { actions: [spawn('d', 1, 0)] }
        ]
      }
    ]
  })
  expect(arrivals).toEqual([
    { id: 'a', after: 0 },
    { id: 'b', after: 2 },
    { id: 'd', after: 6 }
  ])
})
