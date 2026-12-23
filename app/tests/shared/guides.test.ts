import { describe, expect, it } from 'vitest'
import { MOST_ROUTES, readableRoutes, type StageRoute } from '../../src/shared/guides'

const route = (from: number, by: number): StageRoute => ({
  parts: [
    [
      [from, 0],
      [by, 1],
      [9, 9]
    ]
  ],
  enemies: ['e']
})

describe('readableRoutes', () => {
  it('leaves a few ways as they are', () => {
    const few = [route(0, 1), route(0, 2)]
    expect(readableRoutes(few)).toBe(few)
  })
  it('of many keeps one from every entrance before the others', () => {
    const many = [...Array.from({ length: 30 }, (_, i) => route(0, i)), route(1, 0), route(2, 0)]
    const shown = readableRoutes(many)
    expect(shown).toHaveLength(MOST_ROUTES)
    expect(shown.slice(0, 3).map((r) => r.parts[0][0][0])).toEqual([0, 1, 2])
  })
})
