import { describe, expect, it } from 'vitest'
import { elementColor, elementName, onElementColor, pathName } from '../../src/shared/elements'

const lum = (hex: string): number => {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

describe('elements', () => {
  it.each([undefined, 'Unheard of', 'constructor'])(
    '%s has a colour with readable text on it',
    (e) => {
      const [x, y] = [lum(elementColor(e)), lum(onElementColor(e))].sort((a, b) => b - a)
      expect((x + 0.05) / (y + 0.05)).toBeGreaterThanOrEqual(4.5)
    }
  )

  it('only Honkai Star Rail names are translated from internal ones', () => {
    expect([elementName('Thunder', 'hsr'), pathName('Knight', 'hsr')]).toEqual([
      'Lightning',
      'Preservation'
    ])
    expect([elementName('Thunder', 'sp'), pathName('Knight', 'sp')]).toEqual(['Thunder', 'Knight'])
  })
})
