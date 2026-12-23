// Draws build/icon.ico: three bars of a tier list, the first one the longest. Run with `npm run icon`.
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { deflateSync } from 'node:zlib'

/** x, y, width, height, corner radius, in pixels */
type Box = [number, number, number, number, number]

const SIZES = [16, 20, 24, 32, 40, 48, 64, 128, 256]
const hex = (c: string): number[] => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))
const GROUND = ['#2b2350', '#141026'].map(hex)
const BARS = ['#f2c94c', '#9d8bff', '#4fc3a1'].map(hex)
const LENGTHS = [1, 0.72, 0.46]

/** Small sizes sit on whole pixels, or the bars turn grey. */
function shapes(size: number): { colour: number[]; box: Box }[] {
  const px = (v: number): number => Math.max(1, Math.round(v * size))
  const pad = size <= 24 ? px(0.18) : px(0.2)
  const bar = px(0.15)
  const gap = Math.floor((size - 2 * pad - 3 * bar) / 2)
  const top = Math.round((size - 3 * bar - 2 * gap) / 2)
  const mark = size >= 32 ? bar : 0
  const space = mark ? px(0.06) : 0
  const room = size - 2 * pad - mark - space
  return BARS.flatMap((colour, i) => {
    const y = top + i * (bar + gap)
    const rest: { colour: number[]; box: Box } = {
      colour,
      box: [pad + mark + space, y, Math.round(room * LENGTHS[i]), bar, size < 32 ? 0.8 : bar / 3]
    }
    return mark ? [{ colour, box: [pad, y, mark, bar, bar / 3] }, rest] : [rest]
  })
}

function inside(px: number, py: number, [x, y, w, h, r]: Box): boolean {
  const dx = Math.max(x + r - px, px - (x + w - r), 0)
  const dy = Math.max(y + r - py, py - (y + h - r), 0)
  return px >= x && px <= x + w && py >= y && py <= y + h && dx * dx + dy * dy <= r * r
}

/** RGBA, 8x8 samples for each pixel. */
function draw(size: number): Buffer {
  const N = 8
  const bars = shapes(size)
  const plate: Box = [0, 0, size, size, size * 0.22]
  const out = Buffer.alloc(size * size * 4)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const sum = [0, 0, 0]
      let n = 0
      for (let s = 0; s < N * N; s++) {
        const [px, py] = [x + ((s % N) + 0.5) / N, y + (Math.floor(s / N) + 0.5) / N]
        if (!inside(px, py, plate)) continue
        n++
        const bar = bars.find((b) => inside(px, py, b.box))
        const t = py / size
        for (let c = 0; c < 3; c++)
          sum[c] += bar ? bar.colour[c] : GROUND[0][c] * (1 - t) + GROUND[1][c] * t
      }
      if (n)
        out.set(
          [...sum.map((v) => Math.round(v / n)), Math.round((n / (N * N)) * 255)],
          (y * size + x) * 4
        )
    }
  return out
}

function crc(data: Buffer): number {
  let c = ~0
  for (const byte of data) {
    c ^= byte
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0)
  }
  return ~c >>> 0
}
function png(size: number, rgba: Buffer): Buffer {
  const chunk = (type: string, data: Buffer): Buffer => {
    const body = Buffer.concat([Buffer.from(type), data])
    const [length, sum] = [Buffer.alloc(4), Buffer.alloc(4)]
    length.writeUInt32BE(data.length)
    sum.writeUInt32BE(crc(body))
    return Buffer.concat([length, body, sum])
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(size, 0)
  head.writeUInt32BE(size, 4)
  head.set([8, 6], 8)
  const rows = Array.from({ length: size }, (_, y) =>
    Buffer.concat([Buffer.alloc(1), rgba.subarray(y * size * 4, (y + 1) * size * 4)])
  )
  return Buffer.concat([
    Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'),
    chunk('IHDR', head),
    chunk('IDAT', deflateSync(Buffer.concat(rows), { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ])
}
/** The format every reader of small icons knows: rows from the bottom, blue first, then an empty mask. */
function bitmap(size: number, rgba: Buffer): Buffer {
  const head = Buffer.alloc(40)
  head.writeUInt32LE(40, 0)
  head.writeInt32LE(size, 4)
  head.writeInt32LE(size * 2, 8)
  head.writeUInt16LE(1, 12)
  head.writeUInt16LE(32, 14)
  const pixels = Buffer.alloc(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const from = ((size - 1 - Math.floor(i / size)) * size + (i % size)) * 4
    pixels.set([rgba[from + 2], rgba[from + 1], rgba[from], rgba[from + 3]], i * 4)
  }
  return Buffer.concat([head, pixels, Buffer.alloc(Math.ceil(size / 32) * 4 * size)])
}

const images = SIZES.map((s) => (s === 256 ? png : bitmap)(s, draw(s)))
const header = Buffer.alloc(6 + 16 * SIZES.length)
header.writeUInt16LE(1, 2)
header.writeUInt16LE(SIZES.length, 4)
let at = header.length
SIZES.forEach((s, i) => {
  const e = 6 + 16 * i
  header.set([s % 256, s % 256], e)
  header.writeUInt16LE(1, e + 4)
  header.writeUInt16LE(32, e + 6)
  header.writeUInt32LE(images[i].length, e + 8)
  header.writeUInt32LE(at, e + 12)
  at += images[i].length
})
writeFileSync(join(__dirname, '../build/icon.ico'), Buffer.concat([header, ...images]))
