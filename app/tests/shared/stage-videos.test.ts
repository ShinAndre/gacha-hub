import { describe, expect, it } from 'vitest'
import type { Stage, StageIndex } from '../../src/shared/guides'
import {
  keysIn,
  labelOf,
  marksIn,
  stagesByName,
  startOf,
  videosFor
} from '../../src/shared/stage-videos'

const all = (): boolean => true
const stage = (
  id: string,
  code: string,
  mode?: Stage['mode']
): StageIndex['groups'][number]['stages'][number] => ({
  id,
  code,
  name: `Name of ${code}`,
  path: '',
  sanity: 0,
  exp: 0,
  lmd: 0,
  description: '',
  drops: [],
  ...(mode ? { mode } : {})
})
const group = (
  id: string,
  name: string,
  kind: string,
  ...stages: ReturnType<typeof stage>[]
): StageIndex['groups'][number] => ({ id, name, label: '', kind, stages }) as never
const index = {
  groups: [
    group('tn2', 'Trials for Navigator', 'event', stage('tn2_1', 'TN-1')),
    group('vb2', 'Vector Breakthrough #2: Trial', 'event', stage('vb2_1', 'VEC-01')),
    group('vb1', 'Vector Breakthrough - Inorganic Matters', 'event', stage('vb1_1', 'VEC-01')),
    group('vb0', 'Vector Breakthrough', 'event', stage('vb0_1', 'VEC-01')),
    group('tn1', 'Trials for Navigator', 'event', stage('tn1_1', 'TN-1')),
    group('hs', 'Here', 'event', stage('hs1', 'HS-EX-1'), stage('hs2', 'HS-EX-2')),
    group(
      'c12',
      'All Quiet',
      'campaign',
      stage('s12', '12-7', 'Standard'),
      stage('a12', '12-7', 'Adverse'),
      stage('h12', 'H12-1')
    ),
    group('an', 'Annihilation', 'annihilation', stage('an1', 'Yan'))
  ],
  items: {},
  enemies: {},
  units: {}
} as StageIndex
const found = (title: string): string[] =>
  stagesByName(index)
    .find(title)
    .map((s) => s.id)

describe('stages in a title', () => {
  it.each([
    ['AD-EX-1 to 3 + Challenge Mode | Low End Squad |【Arknights】', 'AD-EX1 AD-EX2 AD-EX3'],
    ['All AD Stages | AD-1 to AD-3 | AFK Easy Strategy', 'AD1 AD2 AD3'],
    ['H16-1 + H16-2 | Premium AFK', 'H16-1 H16-2'],
    ['【明日方舟/Arknights】[OF-EX5 Challenge Mode] - High End Squad', 'OF-EX5'],
    ['【Arknights】BD-S-1 & 2 Preset Squad Guides', 'BD-S1 BD-S2'],
    ['VEC-SP07, 13, 14 Easy Guides', 'VEC-SP7 VEC-SP13 VEC-SP14'],
    ['VEC-A to VEC-C | All-Out Effort', 'VEC-A VEC-B VEC-C'],
    ['SN-S-1-A | AFK Strategy', 'SN-S1-A'],
    ['1-7 with 3-4 star operators', '1-7'],
    ['CC#5 Rotating Map 4 200 Points', '']
  ])('%s', (title, keys) => expect(keysIn(title, all).join(' ')).toBe(keys))

  it('tells apart events that use the same codes, or matches none of them', () => {
    expect(found('Trials for Navigator #1 - TN-1 Basic')).toEqual(['tn1_1'])
    expect(found('Trials for Navigator #2 - TN-1 Basic')).toEqual(['tn2_1'])
    expect(found('TN-1 Basic')).toEqual([])
    expect(found('VB#2 VEC-01')).toEqual(['vb2_1'])
    expect(found('VEC-01 | Vector Breakthrough')).toEqual(['vb0_1'])
    expect(found('VEC-01 | Vector Breakthrough - Inorganic Matters')).toEqual(['vb1_1'])
    expect(found('VB#3 VEC-01')).toEqual([])
  })

  it('knows whole chapters, whole events and operations by name', () => {
    expect(found('All Chapter 12 Stages + Adverse Environment')).toEqual(['s12', 'a12'])
    expect(found('All HS-EX Stages + Challenge Mode | Low End Squad')).toEqual(['hs1', 'hs2'])
    expect(found('Annihilation 9 - Name of Yan | Low End')).toEqual(['an1'])
  })
})

it('puts the first author first, and the guide for the right version of the stage', () => {
  const list: [string, number, string][] = [
    ['e', 1, '12-7 Adverse Low Rarity Guide'],
    ['t', 0, '12-7 | Trust Farm'],
    ['a', 0, '12-7 Adverse | Low End Squad'],
    ['b', 0, '12-7 | Low End Squad'],
    ['c', 0, 'All Chapter 12 Stages + Adverse | AFK Easy Strategy']
  ]
  const [standard, adverse] = index.groups[6].stages
  const ids = (s: typeof standard): string =>
    videosFor(s, index, list)
      .map((v) => v.id)
      .join('')
  expect(ids(standard)).toBe('bcate')
  expect(ids(adverse)).toBe('acbte')
  expect(videosFor(standard, index, list)[1]).toMatchObject({
    label: 'AFK, easy, also Adverse',
    several: false
  })
  expect(labelOf('1-1 Challenge Mode - Low Rarity Squad')).toBe('Low rarity, Challenge Mode')
})

it('finds the moment of a stage in the text under the video', () => {
  const marks = marksIn('Text 1:00\n0:00 12-6\n3:16 12-7\n1:02:03  12-7 Adverse\n')
  expect(marks.map((m) => m.at)).toEqual([0, 196, 3723])
  const [standard, adverse, hard] = index.groups[6].stages
  expect(startOf(standard, marks)).toBe(196)
  expect(startOf(adverse, marks)).toBe(3723)
  expect(startOf(hard, marks)).toBeNull()
})
