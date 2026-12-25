import { layer, linear, many, noise, random, TAU, wrap } from './draw'
import type { SceneLook } from './types'

const SIDE = 66
const TALL = SIDE * 0.866

/** Originium crystals that rise in front of a grid of triangles, and a line that scans them. */
export const rhodes: SceneLook = {
  make({ c, w, h, light, emblem, look: eye }) {
    const wall = linear(
      c,
      [0, 0, w, h],
      [
        [0, light ? '#e8eef1' : '#12181c'],
        [1, light ? '#c9d6dd' : '#24323a']
      ]
    )
    const tile = light ? '0,120,170' : '86,200,239'
    const edge = light ? '#ffffff88' : '#ffffff12'
    const stone = light ? '60,74,84' : '10,14,17'
    const [front, back] = light ? ['#e07a00', '#e07a0055'] : ['#ffb23ecc', '#ffb23e33']
    const crystals = many(9, (i) => ({
      x: w * (0.3 + 0.075 * i) + random(0, 50),
      y: random(0, h),
      size: random(20, 74),
      turn: random(0, TAU),
      spin: random(0.12, 0.35),
      rise: random(5, 14)
    }))
    const dust = many(70, () => [random(0, w), random(0, h), random(0.2, 1)])
    return (s) => {
      c.fillStyle = wall
      c.fillRect(0, 0, w, h)
      c.lineWidth = 1
      c.strokeStyle = edge
      for (let j = -1; j < h / TALL + 1; j++)
        for (let i = -1; i < w / SIDE + 1; i++) {
          const lit = noise(i * 0.28 + 9, j * 0.28 + 9, s * 0.32)
          if (lit < 0.5) continue
          const [x, y] = [i * SIDE + (j & 1 ? SIDE / 2 : 0), j * TALL]
          c.beginPath()
          c.moveTo(x, y)
          c.lineTo(x + SIDE, y)
          c.lineTo(x + SIDE / 2, y + TALL)
          c.closePath()
          c.fillStyle = `rgba(${tile},${(lit - 0.5) * 0.42})`
          c.fill()
          c.stroke()
        }
      // the instrument that measures them, around the mark
      layer(c, eye, 12, () => {
        const [x, y] = [w - h * 0.36, h * 0.34]
        c.strokeStyle = light ? '#00719c' : '#56c8ef'
        for (const [r, gap, turn, wide] of [
          [0.44, 3, 0.05, 2],
          [0.4, 26, -0.12, 7],
          [0.36, 1.2, 0.2, 1]
        ]) {
          c.save()
          c.translate(x, y)
          c.rotate(s * turn)
          c.globalAlpha = 0.4
          c.lineWidth = wide
          c.setLineDash([(h * gap) / 100, (h * gap) / 160])
          c.beginPath()
          c.arc(0, 0, h * r, 0, TAU)
          c.stroke()
          c.restore()
        }
      })
      c.lineWidth = 1.4
      if (emblem.complete && emblem.naturalWidth) {
        const size = h * 0.8
        c.globalAlpha = 0.12 + 0.03 * Math.sin(s)
        // a white mark, to be seen on a light wall as well
        if (light) c.filter = 'invert(1)'
        c.drawImage(emblem, w - size * 0.95, -h * 0.06, size, size)
        c.filter = 'none'
        c.globalAlpha = 1
      }
      for (const p of crystals) {
        const y = wrap(p.y - s * p.rise, h + 200) - 100
        const a = p.turn + s * p.spin
        /** A corner of the crystal on the screen, and how far it is. */
        const corner = (cx: number, cy: number, cz: number): [number, number, number] => [
          p.x - eye.x * p.size * 0.7 + p.size * (cx * Math.cos(a) + cz * Math.sin(a)),
          y - eye.y * p.size * 0.4 + p.size * cy,
          cz * Math.cos(a) - cx * Math.sin(a)
        ]
        const tips = [corner(0, -1.7, 0), corner(0, 1.7, 0)]
        const waist = many(5, (i) => corner(Math.cos((i * TAU) / 5), 0, Math.sin((i * TAU) / 5)))
        waist.forEach((from, i) => {
          const to = waist[(i + 1) % 5]
          const near = (from[2] + to[2]) / 2
          c.fillStyle = `rgba(${stone},${near > 0 ? 0.45 + 0.4 * near : 0.25})`
          c.strokeStyle = near > 0 ? front : back
          for (const tip of tips) {
            c.beginPath()
            c.moveTo(tip[0], tip[1])
            c.lineTo(from[0], from[1])
            c.lineTo(to[0], to[1])
            c.closePath()
            c.fill()
            c.stroke()
          }
        })
      }
      c.fillStyle = light ? '#2f5a6c' : '#dff4fb'
      for (const [x, y, z] of dust) {
        c.globalAlpha = z * 0.6
        c.fillRect(x - eye.x * 40 * z, (y + s * 22 * z) % h, 2, 2)
      }
      c.globalAlpha = 1
      const scan = (((s * 0.12) % 1.2) - 0.1) * w
      c.fillStyle = linear(
        c,
        [scan - 150, 0, scan, 0],
        [
          [0, '#35b8e600'],
          [1, '#35b8e640']
        ]
      )
      c.fillRect(scan - 150, 0, 150, h)
      c.fillStyle = light ? '#0a86b4' : '#7ad9f7'
      c.fillRect(scan, 0, 1.5, h)
    }
  },
  ms: 650,
  // bars that slide in from the left, one after the other, and out on the right
  change({ c, w, h, light }, k) {
    const bars = 7
    for (let i = 0; i < bars; i++) {
      const q = Math.max(0, Math.min(1, k * 1.7 - i * 0.1))
      const [from, to] = [Math.max(0, q - 0.5) * 2, Math.min(1, q * 2)]
      c.fillStyle = i % 3 === 1 ? '#35b8e6' : light ? '#f7fafb' : '#0b0f12'
      c.fillRect(w * from, (i * h) / bars, w * (to - from), h / bars + 1)
    }
  }
}
