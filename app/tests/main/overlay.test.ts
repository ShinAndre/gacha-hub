import { expect, it, vi } from 'vitest'

vi.mock('electron', () => ({}))
vi.mock('@electron-toolkit/utils', () => ({ is: { dev: false } }))
const { places } = await import('../../src/main/overlay')

it('stands at both sides of every display, always inside it', () => {
  const displays = [
    { x: 0, y: 0, width: 1920, height: 1080 },
    { x: 1920, y: 4, width: 1280, height: 600 }
  ]
  const spots = places(displays)
  expect(spots).toHaveLength(4)
  spots.forEach((s, i) => {
    const d = displays[i >> 1]
    expect(s.x).toBeGreaterThanOrEqual(d.x)
    expect(s.y).toBeGreaterThanOrEqual(d.y)
    expect(s.x + s.width).toBeLessThanOrEqual(d.x + d.width)
    expect(s.y + s.height).toBeLessThanOrEqual(d.y + d.height)
  })
})
