import { layer, many, noise, random, TAU } from './draw'
import type { SceneLook } from './types'

const CELL = 26
const YELLOW = '#fff200'

/** Contour lines of a land that moves, and the belts of the factory with their crates. */
export const endfield: SceneLook = {
  make({ c, w, h, light, look: eye }) {
    const land = light ? '#e6e4db' : '#17181a'
    const [thin, thick] = light ? ['#17181a30', '#17181a66'] : ['#f3f2ec1c', '#f3f2ec44']
    const [rim, belt, tread] = light
      ? ['#17181a', '#f3f2ec', '#17181a55']
      : ['#6d6e6a', '#26282b', '#f3f2ec44']
    const [cols, rows] = [Math.ceil(w / CELL) + 1, Math.ceil(h / CELL) + 1]
    const height = new Float32Array(cols * rows)
    const belts = many(7, (i) => {
      const y = h * (0.3 + 0.1 * i)
      const turn = w * random(0.35, 0.8)
      const end = Math.max(h * 0.24, y + random(-110, 110))
      const points = [
        [-60, y],
        [turn, y],
        [turn, end],
        [w + 60, end]
      ]
      const sides = points
        .slice(1)
        .map(([x2, y2], n) => Math.hypot(x2 - points[n][0], y2 - points[n][1]))
      return {
        points,
        sides,
        long: sides.reduce((a, b) => a + b),
        speed: random(50, 90),
        first: random(0, 200)
      }
    })
    const contours = (): void => {
      for (let k = 0; k < 9; k++) {
        const level = 0.2 + k * 0.07
        c.beginPath()
        for (let j = 0; j < rows - 1; j++)
          for (let i = 0; i < cols - 1; i++) {
            const n = j * cols + i
            const [a, b, d, e] = [height[n], height[n + 1], height[n + cols + 1], height[n + cols]]
            const [x, y] = [i * CELL, j * CELL]
            const cut: number[] = []
            if (a > level !== b > level) cut.push(x + (CELL * (level - a)) / (b - a), y)
            if (b > level !== d > level) cut.push(x + CELL, y + (CELL * (level - b)) / (d - b))
            if (e > level !== d > level) cut.push(x + (CELL * (level - e)) / (d - e), y + CELL)
            if (a > level !== e > level) cut.push(x, y + (CELL * (level - a)) / (e - a))
            for (let p = 0; p + 3 < cut.length; p += 4) {
              c.moveTo(cut[p], cut[p + 1])
              c.lineTo(cut[p + 2], cut[p + 3])
            }
          }
        c.strokeStyle = k % 3 ? thin : thick
        c.lineWidth = k % 3 ? 1 : 1.6
        c.stroke()
      }
    }
    const marks = many(16, () => [random(0.05, 1), random(0.05, 0.95), random(0, TAU)])
    /** The survey of the land: a dial that turns, its hand, and crosses that light up as it passes. */
    const survey = (s: number): void => {
      const [x, y, r] = [w * 0.82, h * 0.3, h * 0.24]
      c.strokeStyle = thick
      c.fillStyle = thick
      c.lineWidth = 1.6
      for (const k of [1, 0.66, 0.33]) {
        c.beginPath()
        c.arc(x, y, r * k, 0, TAU)
        c.stroke()
      }
      for (let i = 0; i < 72; i++) {
        const a = (i / 72) * TAU + s * 0.05
        const long = i % 6 ? 6 : 14
        c.beginPath()
        c.moveTo(x + Math.cos(a) * (r + 5), y + Math.sin(a) * (r + 5))
        c.lineTo(x + Math.cos(a) * (r + 5 + long), y + Math.sin(a) * (r + 5 + long))
        c.stroke()
      }
      const hand = s * 0.7
      c.fillStyle = light ? '#fff20066' : '#fff20022'
      c.beginPath()
      c.moveTo(x, y)
      c.arc(x, y, r, hand - 0.7, hand)
      c.fill()
      c.strokeStyle = light ? '#17181a' : YELLOW
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + Math.cos(hand) * r, y + Math.sin(hand) * r)
      c.stroke()
      for (const [mx, my, phase] of marks) {
        const lit = Math.max(0, Math.cos(s * 0.7 - phase)) ** 6
        c.fillStyle = lit > 0.4 ? YELLOW : light ? '#17181a88' : '#f3f2ec66'
        const size = 5 + lit * 5
        c.fillRect(w * mx - size, h * my - 1, size * 2, 2)
        c.fillRect(w * mx - 1, h * my - size, 2, size * 2)
      }
    }
    return (s) => {
      c.fillStyle = land
      c.fillRect(0, 0, w, h)
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < cols; i++)
          height[j * cols + i] =
            noise(i * 0.105 + s * 0.05, j * 0.105, s * 0.06) * 0.75 +
            noise(i * 0.24, j * 0.24, s * 0.08 + 9) * 0.25
      contours()
      layer(c, eye, 14, () => survey(s))
      c.translate(-eye.x * 26, -eye.y * 14)
      for (const { points, sides, long, speed, first } of belts) {
        c.beginPath()
        for (const [x, y] of points) c.lineTo(x, y)
        c.strokeStyle = rim
        c.lineWidth = 13
        c.stroke()
        c.strokeStyle = belt
        c.lineWidth = 10
        c.stroke()
        c.setLineDash([3, 11])
        c.lineDashOffset = -s * speed
        c.strokeStyle = tread
        c.lineWidth = 8
        c.stroke()
        c.setLineDash([])
        for (let d = (first + s * speed) % 190; d < long; d += 190) {
          let [rest, i] = [d, 0]
          while (i < sides.length - 1 && rest > sides[i]) rest -= sides[i++]
          const [[x1, y1], [x2, y2]] = [points[i], points[i + 1]]
          const k = sides[i] ? rest / sides[i] : 0
          const [x, y] = [x1 + (x2 - x1) * k, y1 + (y2 - y1) * k]
          c.fillStyle = '#17181a'
          c.fillRect(x - 11, y - 11, 22, 22)
          c.fillStyle = YELLOW
          c.fillRect(x - 9, y - 9, 18, 18)
          c.fillStyle = '#17181a'
          c.fillRect(x - 4, y - 1, 8, 2)
        }
      }
    }
  },
  ms: 750,
  // squares that grow and shrink again from one corner to the other
  change({ c, w, h, light }, k) {
    const side = 64
    for (let y = 0; y < h; y += side)
      for (let x = 0; x < w; x += side) {
        const q = k * 2.2 - ((x + y) / (w + h)) * 1.2
        const size = side * Math.min(1, q < 0.5 ? q * 2 : 2 - q * 2)
        if (size <= 0) continue
        c.fillStyle = (x / side + y / side) % 5 ? (light ? '#17181a' : '#e6e4db') : YELLOW
        c.fillRect(x + (side - size) / 2, y + (side - size) / 2, size, size)
      }
  }
}
