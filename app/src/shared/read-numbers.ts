/** Reads the white numbers Arknights draws over a stage. Pure: the pixels come from whoever has the picture. */

/** One byte per pixel, the lowest of red, green and blue: only what is white stays bright. */
export interface Grey {
  w: number
  h: number
  px: Uint8Array | Uint8ClampedArray
}

export const GRID = { w: 8, h: 12 }

export interface Glyph {
  x: number
  w: number
  h: number
  /** how full each cell of the grid is, 0 to 1 */
  cells: number[]
}

/** The white shapes as tall as digits, from the left. `height`: that of a digit in this picture. */
export function findGlyphs({ w, h, px }: Grey, height: number): Glyph[] {
  let max = 0
  for (const v of px) if (v > max) max = v
  const sorted = Uint8Array.from(px).sort()
  const ground = sorted[sorted.length >> 1]
  // the game darkens everything while it is paused, so there is no fixed white
  if (max - ground < 50) return []
  const cut = ground + (max - ground) * 0.5
  const seen = new Uint8Array(w * h)
  const glyphs: Glyph[] = []
  for (let start = 0; start < px.length; start++) {
    if (seen[start] || px[start] < cut) continue
    const stack = [start]
    const own: number[] = []
    seen[start] = 1
    let [x0, x1, y0, y1] = [w, 0, h, 0]
    while (stack.length > 0) {
      const p = stack.pop() as number
      const [x, y] = [p % w, Math.floor(p / w)]
      own.push(p)
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      y0 = Math.min(y0, y)
      y1 = Math.max(y1, y)
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const [nx, ny] = [x + dx, y + dy]
          const n = ny * w + nx
          if (nx < 0 || ny < 0 || nx >= w || ny >= h || seen[n] || px[n] < cut) continue
          seen[n] = 1
          stack.push(n)
        }
    }
    const [gw, gh] = [x1 - x0 + 1, y1 - y0 + 1]
    if (gh < height * 0.75 || gh > height * 1.35 || gw > height * 1.3) continue
    const cells = new Array<number>(GRID.w * GRID.h).fill(0)
    const inside = new Uint8Array(gw * gh)
    for (const p of own) inside[(Math.floor(p / w) - y0) * gw + (p % w) - x0] = 1
    // each cell of the grid covers part of the shape, whatever its size
    const N = 4
    for (let i = 0; i < GRID.h * N; i++)
      for (let k = 0; k < GRID.w * N; k++) {
        const at =
          Math.floor(((i + 0.5) / (GRID.h * N)) * gh) * gw +
          Math.floor(((k + 0.5) / (GRID.w * N)) * gw)
        cells[Math.floor(i / N) * GRID.w + Math.floor(k / N)] += inside[at] / (N * N)
      }
    glyphs.push({ x: x0, w: gw, h: gh, cells })
  }
  return glyphs.sort((a, b) => a.x - b.x)
}

interface Shape {
  name: string
  /** width for a height of 1 */
  ratio: number
  cells: number[]
}

/** The digits of the game, averaged from a stage played at 1920x1080: how full each cell is, 0 to 9, row by row. */
const SHAPES: Shape[] = (
  [
    [
      '/',
      0.59,
      '000000490000017500000671000029300000761000029200000960000058200003950000178000004940000095000000'
    ],
    [
      '0',
      0.87,
      '017997101762277148000183740000568100002980000019800000198100002973000056470001831771177101899710'
    ],
    [
      '1',
      0.38,
      '000005990003999902797799698306992500069900000699000006990000069900000699000006990000069900000599'
    ],
    [
      '2',
      0.69,
      '048998304950169285000066200000490000005800000185000017700003870000385100148300006930000099999999'
    ],
    [
      '3',
      0.7,
      '028998402950059476000067210000580000028400057950000456820000005831000039840000584851058504899850'
    ],
    [
      '4',
      0.75,
      '000006500000295000018760001855600056056002920560182005607611157188888999011115610000055000000550'
    ],
    [
      '5',
      0.7,
      '089999930864444219200000370000004637750059633781340001760000004831000038840000674850059304899830'
    ],
    [
      '6',
      0.72,
      '000291000018400000570000038100000887861059633681850000669100003791000038850000664841059204899730'
    ],
    [
      '7',
      0.73,
      '999999973555558500000291000007500000390000007500000390000008500000381000008400000490000008500000'
    ],
    [
      '8',
      0.73,
      '038997202930059156000083550000821840148002999720285557708400007591000038830000565810039204899830'
    ],
    [
      '9',
      0.74,
      '037998302960069266000067930000299300001976000058396335940189888000022830000184000006600000390000'
    ]
  ] as const
).map(([name, ratio, cells]) => ({ name, ratio, cells: [...cells].map((c) => Number(c) / 9) }))

/** Mean difference of the cells, and of the proportions: a 1 stretched over the grid could pass for something else. */
const distance = (g: Glyph, cells: number[], ratio: number): number =>
  cells.reduce((n, c, i) => n + Math.abs(c - g.cells[i]), 0) / cells.length +
  Math.abs(g.w / g.h - ratio) * 0.5

const FAR = 0.2
const APART = 0.04

/** The character a shape is, or null when it is not clearly one. */
export function nameGlyph(g: Glyph, shapes: Shape[] = SHAPES): string | null {
  const [best, second] = shapes
    .map((s) => ({ name: s.name, far: distance(g, s.cells, s.ratio) }))
    .sort((a, b) => a.far - b.far)
  return best.far <= FAR && second.far - best.far >= APART ? best.name : null
}

export function readText(picture: Grey, height: number, shapes?: Shape[]): string | null {
  const names = findGlyphs(picture, height).map((g) => nameGlyph(g, shapes))
  return names.length > 0 && !names.includes(null) ? names.join('') : null
}

/** "12/45" */
export function readKills(picture: Grey, height: number): { kills: number; total: number } | null {
  const m = /^(\d{1,3})\/(\d{1,3})$/.exec(readText(picture, height) ?? '')
  return m && Number(m[1]) <= Number(m[2]) ? { kills: Number(m[1]), total: Number(m[2]) } : null
}

export function readPoints(picture: Grey, height: number): number | null {
  const text = readText(picture, height) ?? ''
  return /^\d{1,3}$/.test(text) ? Number(text) : null
}
