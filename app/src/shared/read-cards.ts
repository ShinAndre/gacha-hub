/** Recognises the operators in the row of cards at the bottom of a stage. Pure: the pixels come from whoever has the picture. */

/** Red, green, blue and alpha, a byte each. */
export interface Rgba {
  w: number
  h: number
  px: Uint8Array | Uint8ClampedArray
}

/** A portrait made very small: enough to tell every operator and outfit apart. */
export const SIDE = 20
export const CELLS = SIDE * SIDE

export interface Print {
  /** red, green and blue of each cell */
  rgb: Uint8Array
  /** 1 where the portrait is, 0 where the game shows through */
  solid: Uint8Array
}

export interface Face {
  /** of the operator, the same for all the outfits */
  id: string
  print: Print
}

/** The part of a card nothing is drawn over: below the class and the cost, above the frame. Parts of its side. */
export const SEEN = { x: 0.08, y: 0.3, w: 0.84, h: 0.55 }

/** Averages part of a picture into the cells of a print. */
export function printOf(
  { w, h, px }: Rgba,
  part: { x: number; y: number; w: number; h: number } = { x: 0, y: 0, w, h }
): Print {
  const rgb = new Uint8Array(CELLS * 3)
  const solid = new Uint8Array(CELLS)
  const edge = (from: number, size: number, i: number, most: number): number =>
    Math.min(most, Math.max(0, Math.round(from + (size * i) / SIDE)))
  for (let row = 0; row < SIDE; row++)
    for (let col = 0; col < SIDE; col++) {
      const [x0, y0] = [edge(part.x, part.w, col, w - 1), edge(part.y, part.h, row, h - 1)]
      const x1 = Math.max(x0 + 1, edge(part.x, part.w, col + 1, w))
      const y1 = Math.max(y0 + 1, edge(part.y, part.h, row + 1, h))
      const sum = [0, 0, 0, 0]
      for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) for (let k = 0; k < 4; k++) sum[k] += px[4 * (y * w + x) + k]
      const n = (x1 - x0) * (y1 - y0)
      const cell = row * SIDE + col
      for (let k = 0; k < 3; k++) rgb[3 * cell + k] = sum[k] / n
      solid[cell] = sum[3] / n > 200 ? 1 : 0
    }
  return { rgb, solid }
}

/** How much a card looks like a portrait, up to 1, whatever the light: cards nobody can pay are drawn dark. */
export function likeness(card: Print, face: Print): number {
  let [n, a, b] = [0, 0, 0]
  for (let i = 0; i < CELLS; i++) {
    if (!face.solid[i]) continue
    n++
    for (let k = 3 * i; k < 3 * i + 3; k++) {
      a += card.rgb[k]
      b += face.rgb[k]
    }
  }
  if (n < CELLS / 10) return 0
  a /= 3 * n
  b /= 3 * n
  let [both, one, other] = [0, 0, 0]
  for (let i = 0; i < CELLS; i++) {
    if (!face.solid[i]) continue
    for (let k = 3 * i; k < 3 * i + 3; k++) {
      const [p, q] = [card.rgb[k] - a, face.rgb[k] - b]
      both += p * q
      one += p * p
      other += q * q
    }
  }
  return both / Math.sqrt(one * other + 1)
}

/** On a real match cards scored 0.92 or more, 0.17 above anybody else; whatever is no card, 0.84 at most. */
const SURE = 0.88
const APART = 0.08

export type CardState = 'ready' | 'dear' | 'cooling'
export interface Card {
  id: string
  /** `dear`: not enough points yet; `cooling`: it left the field and cannot come back yet */
  state: CardState
}

/** Whose card it is; null when it is none, or not surely. */
export function nameCard(card: Print, faces: Face[]): Card | null {
  const best = new Map<string, { score: number; face: Face }>()
  for (const face of faces) {
    const score = likeness(card, face.print)
    if (score > (best.get(face.id)?.score ?? 0)) best.set(face.id, { score, face })
  }
  const [first, second] = [...best.values()].sort((a, b) => b.score - a.score)
  if (!first || first.score < SURE || first.score - (second?.score ?? 0) < APART) return null
  // the cards nobody can pay yet have half the light: 0.5 against 1 on the real match
  const light = spread(card, first.face.print) / spread(first.face.print, first.face.print)
  return { id: first.face.id, state: light > 0.75 ? 'ready' : 'dear' }
}

/** How far the greens go from their mean, over the solid part of `on`. */
function spread(p: Print, on: Print): number {
  let [n, sum, squares] = [0, 0, 0]
  for (let i = 0; i < CELLS; i++) {
    if (!on.solid[i]) continue
    const v = p.rgb[3 * i + 1]
    n++
    sum += v
    squares += v * v
  }
  return Math.sqrt(Math.max(1, squares / n - (sum / n) ** 2))
}

/** The clock over a card that is cooling down, in parts of the card. */
const CLOCK = { x: 0.5, y: 0.56, r: 0.31 }
const AROUND = Array.from({ length: CELLS }, (_, i) => {
  const x = SEEN.x + (((i % SIDE) + 0.5) / SIDE) * SEEN.w - CLOCK.x
  const y = SEEN.y + ((Math.floor(i / SIDE) + 0.5) / SIDE) * SEEN.h - CLOCK.y
  return Math.hypot(x, y) > CLOCK.r
})

/** Dark red all over: on the real match red was more than twice green and blue. */
export function isCooling(card: Print): boolean {
  let [red, other] = [0, 0]
  for (let i = 0; i < CELLS; i++) {
    if (!AROUND[i]) continue
    red += card.rgb[3 * i]
    other += Math.max(card.rgb[3 * i + 1], card.rgb[3 * i + 2])
  }
  return red > 1.7 * other
}

/** Who is under the red, among the few it can be. The right one scored 0.73 or more, the others 0.69 at most. */
export function nameCooling(card: Print, faces: Face[]): string | null {
  const score = ({ solid, rgb }: Print): number => {
    const cells = [...solid.keys()].filter((i) => solid[i] && AROUND[i])
    const light = (from: Uint8Array, i: number): number => from[3 * i + 1] + from[3 * i + 2]
    const mean = (from: Uint8Array): number =>
      cells.reduce((sum, i) => sum + light(from, i), 0) / cells.length
    const [a, b] = [mean(card.rgb), mean(rgb)]
    let [both, one, two] = [0, 0, 0]
    for (const i of cells) {
      const [p, q] = [light(card.rgb, i) - a, light(rgb, i) - b]
      both += p * q
      one += p * p
      two += q * q
    }
    return both / Math.sqrt(one * two + 1)
  }
  const best = new Map<string, number>()
  for (const f of faces) best.set(f.id, Math.max(best.get(f.id) ?? 0, score(f.print)))
  const [first, second] = [...best].sort((a, b) => b[1] - a[1])
  return first && first[1] >= 0.7 && first[1] - (second?.[1] ?? 0) >= APART ? first[0] : null
}
