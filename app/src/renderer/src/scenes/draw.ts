import type { Look } from './types'

export const TAU = Math.PI * 2

/** A random number between `from` and `to`. */
export const random = (from: number, to: number): number => from + Math.random() * (to - from)

export const many = <T>(count: number, make: (i: number) => T): T[] =>
  Array.from({ length: count }, (_, i) => make(i))

/** The remainder that is never negative. */
export const wrap = (value: number, size: number): number => ((value % size) + size) % size

const order = many(256, (i) => i).sort(() => Math.random() - 0.5)
const table = Uint8Array.from({ length: 512 }, (_, i) => order[i & 255])
const smooth = (x: number): number => x * x * (3 - 2 * x)
const mix = (a: number, b: number, k: number): number => a + (b - a) * k

/** Smooth noise between 0 and 1. */
export function noise(x: number, y: number, z = 0): number {
  const [X, Y, Z] = [Math.floor(x), Math.floor(y), Math.floor(z)]
  const [u, v, w] = [smooth(x - X), smooth(y - Y), smooth(z - Z)]
  const at = (i: number, j: number, k: number): number =>
    table[table[table[(X + i) & 255] + ((Y + j) & 255)] + ((Z + k) & 255)] / 255
  const side = (k: number): number =>
    mix(mix(at(0, 0, k), at(1, 0, k), u), mix(at(0, 1, k), at(1, 1, k), u), v)
  return mix(side(0), side(1), w)
}

/** Draws a layer moved with the mouse, by `depth` pixels at most. */
export function layer(
  c: CanvasRenderingContext2D,
  look: Look,
  depth: number,
  draw: () => void
): void {
  c.save()
  c.translate(-look.x * depth, -look.y * depth * 0.6)
  draw()
  c.restore()
}

type Stops = [at: number, colour: string][]
const filled = (g: CanvasGradient, stops: Stops): CanvasGradient => {
  for (const [at, colour] of stops) g.addColorStop(at, colour)
  return g
}
export const linear = (
  c: CanvasRenderingContext2D,
  [x0, y0, x1, y1]: [number, number, number, number],
  stops: Stops
): CanvasGradient => filled(c.createLinearGradient(x0, y0, x1, y1), stops)
/** A gradient around a point, from `r0` to `r1`. */
export const radial = (
  c: CanvasRenderingContext2D,
  [x, y, r0, r1]: [number, number, number, number],
  stops: Stops
): CanvasGradient => filled(c.createRadialGradient(x, y, r0, x, y, r1), stops)

export function circle(c: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  c.beginPath()
  c.arc(x, y, r, 0, TAU)
}
