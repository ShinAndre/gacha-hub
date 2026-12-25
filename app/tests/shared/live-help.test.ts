import { describe, expect, it } from 'vitest'
import type { Squad, SquadStep } from '../../src/shared/guides'
import {
  createSteady,
  fitSquad,
  follow,
  isUseful,
  moveBy,
  rankSquads,
  START,
  type Progress
} from '../../src/shared/live-help'
import type { Character } from '../../src/shared/types'

const op = (id: string, path: string, rarity = 5): Character => ({
  id,
  game: 'ak',
  name: id,
  path,
  rarity,
  icon: '',
  art: ''
})
const all = [
  op('ines', 'Vanguard', 6),
  op('myrtle', 'Vanguard', 4),
  op('exusiai', 'Sniper', 6),
  op('kroos', 'Sniper', 3),
  op('saria', 'Defender', 6)
]
const byId = (written: string): Character | undefined => all.find((c) => c.id === written)
const pick = (...ids: string[]): Character[] => all.filter((c) => ids.includes(c.id))
const squad = (id: number, operators: string[], choices: string[][] = []): Squad => ({
  id,
  author: '',
  likes: 1,
  dislikes: 0,
  uploaded: '',
  challenge: 'no',
  operators: operators.map((name) => ({ name })),
  choices: choices.map((g) => g.map((name) => ({ name }))),
  ...(choices.length ? { groupNames: choices.map((_, i) => `group ${i}`) } : {})
})

describe('a squad for the operators in use', () => {
  it('replaces who is missing with the same class, never with somebody the squad needs', () => {
    const f = fitSquad(squad(1, ['ines', 'myrtle', 'kroos']), pick('myrtle', 'exusiai'), byId)
    expect(f.cast.get('myrtle')).toMatchObject({ character: { id: 'myrtle' }, swap: false })
    expect(f.cast.get('kroos')).toMatchObject({ character: { id: 'exusiai' }, swap: true })
    expect(f.cast.get('ines')).toEqual({ character: undefined, swap: false })
    expect(f).toMatchObject({ swaps: 1, missing: 1 })
    expect(isUseful(f)).toBe(false)
  })
  it('answers to the name of the group and to that of the operator', () => {
    const f = fitSquad(squad(1, ['saria'], [['exusiai', 'kroos']]), pick('saria', 'kroos'), byId)
    expect(f.cast.get('group 0')?.character?.id).toBe('kroos')
    expect(f.cast.get('kroos')?.character?.id).toBe('kroos')
    expect(isUseful(f)).toBe(true)
  })
  it('puts first the squad with fewest parts missing or replaced, then the most trusted', () => {
    const squads = [
      squad(1, ['ines']),
      squad(2, ['saria']),
      squad(3, ['kroos']),
      squad(4, ['kroos'])
    ]
    expect(rankSquads(squads, pick('kroos', 'myrtle'), byId).map((f) => f.squad.id)).toEqual([
      3, 4, 1, 2
    ])
  })
})

describe('following the steps', () => {
  const steps: SquadStep[] = [
    { do: 'deploy', name: 'a', dp: 10 },
    { do: 'deploy', name: 'b', kills: 5 },
    { do: 'skill', name: 'b' },
    { do: 'retreat', name: 'a', kills: 9 }
  ]
  const read = (p: Progress, kills: number | null, dp: number | null): Progress =>
    follow(steps, p, { kills, total: 20, dp })

  it('waits for the points, then sees the deployment', () => {
    let p = read(START, 0, 8)
    expect(p).toMatchObject({ at: 0, ready: false })
    p = read(p, 0, 10)
    expect(p).toMatchObject({ at: 0, ready: true })
    p = read(p, 0, 11)
    expect(p.at).toBe(0)
    p = read(p, 0, 1)
    expect(p).toMatchObject({ at: 1, ready: false })
    expect(read(p, 5, 6)).toMatchObject({ at: 1, ready: true })
  })
  it('leaves a skill behind only when the enemies of a later step are defeated', () => {
    const p: Progress = { at: 2, ready: true, kills: 6, dp: 5 }
    expect(read(p, 8, 6).at).toBe(2)
    expect(read(p, 9, 6)).toMatchObject({ at: 3, ready: true })
  })
  it('sees a retreat, and ends after the last step', () => {
    // enemies defeated together give points too
    expect(read({ at: 3, ready: true, kills: 9, dp: 5 }, 9, 9).at).toBe(3)
    const end = read({ at: 3, ready: true, kills: 9, dp: 5 }, 9, 11)
    expect(end).toMatchObject({ at: 4, ready: false })
    expect(moveBy(steps, end, 1).at).toBe(4)
    expect(moveBy(steps, end, -1)).toMatchObject({ at: 3, ready: true })
    expect(moveBy(steps, START, -1).at).toBe(0)
  })
  it('keeps still when nothing is read, and begins again with the stage', () => {
    const p: Progress = { at: 3, ready: true, kills: 9, dp: 5 }
    expect(read(p, null, null)).toEqual(p)
    expect(read(p, 0, 10)).toMatchObject({ at: 0, ready: true, kills: 0 })
  })
})

it('a number read once, or impossible, is not believed', () => {
  const steady = createSteady()
  const r = (kills: number, dp: number): { kills: number | null; dp: number | null } =>
    steady({ kills, total: 20, dp })
  expect(r(3, 10)).toMatchObject({ kills: null, dp: null })
  expect(r(3, 11)).toMatchObject({ kills: 3, dp: 11 })
  expect(r(8, 71)).toMatchObject({ kills: null, dp: null })
  expect(r(3, 12)).toMatchObject({ kills: null, dp: null })
  expect(r(3, 12)).toMatchObject({ kills: 3, dp: 12 })
  r(30, 12)
  expect(r(30, 12)).toMatchObject({ kills: null, dp: 12 })
})
