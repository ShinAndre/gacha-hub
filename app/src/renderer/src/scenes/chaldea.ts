import { circle, layer, linear, many, noise, radial, random, TAU, wrap } from './draw'
import type { SceneLook } from './types'

const DARK = {
  sky: ['#01051a', '#04133f', '#0a2f86', '#0d4bb0'],
  floor: ['#07205e', '#020a28'],
  /** lit and unlit stripes of the walls */
  wall: ['#5fc8ff', '#1b46b8'],
  globe: ['#eaffff', '#58d2ff', '#1670ff', '#062a9e'],
  land: '#f4ffff',
  halo: '80,190,255',
  ring: ['#0b1d57', '#3f7fe0', '#bfeaff'],
  gold: '#f6cf66',
  seal: '#8fe6ff',
  pane: '#9deeff',
  cloud: '255,255,255',
  mote: ['#8fe6ff', '#f6cf66', '#ffffff'],
  card: ['#8a5f14', '#f7dc8c', '#5b3a08'],
  cardIn: ['#0d2c78', '#04123a']
}
const LIGHT: typeof DARK = {
  sky: ['#1d4fb4', '#4f8ee2', '#a9cdf6', '#f3f8ff'],
  floor: ['#ffffff', '#c9dbf2'],
  wall: ['#ffffff', '#8fb6ea'],
  globe: ['#ffffff', '#9fe2ff', '#2f7df0', '#123a9c'],
  land: '#ffffff',
  halo: '255,255,255',
  ring: ['#8a6a1c', '#e2bd58', '#fff6d6'],
  gold: '#b8891c',
  seal: '#1d5fc4',
  pane: '#ffffff',
  cloud: '255,255,255',
  mote: ['#ffffff', '#e0b23c', '#4f9bf0'],
  card: ['#a87a1e', '#ffe9a8', '#7d5710'],
  cardIn: ['#2a5cc0', '#123a8a']
}
/** Seconds from one summons to the next, and when the ring opens. */
const BEAT = 11
const OPEN = 3.2
/** The light of each summons, as in the game: blue, gold, and the three colours of the cards. */
const LIGHTS = [
  ['#7fdcff', '#7fdcff', '#7fdcff'],
  ['#ffd866', '#fff0b0', '#ffd866'],
  ['#ff6a5c', '#5aa4ff', '#5fdc6c']
]

/** Marks of the seven classes, in a box of 24. */
const CLASSES = [
  'M12 1l2.500 4v11h-5V5zM6 16h12v2.500H6zM11 18.500h2V23h-2z',
  'M7 2c9 3 9 17 0 20l1.500-3c5-4 5-10 0-14zM2 11h15l-2-2.500L22 12l-7 3.500 2-2.500H2z',
  'M12 0l3.500 7L13 9.500V24h-2V9.500L8.500 7zM6.500 7.500L5 13l5.500-1zM17.500 7.500L19 13l-5.500-1z',
  'M12 2a10 10 0 100 20 10 10 0 000-20zm0 3a7 7 0 110 14 7 7 0 010-14zM11 5.500h2v5h5v2h-5v6h-2v-6H6v-2h5z',
  'M12 0l2 5 5 2-5 2-2 5-2-5-5-2 5-2zM11 14.500h2V24h-2z',
  'M4 4c5-3 11-3 16 0 1 8-3 15-8 19C7 19 3 12 4 4zM7 9l4 3-4 1.500zM17 9l-4 3 4 1.500z',
  'M11 1h2v22h-2zM10 4C6 2 2.500 5 2 9.500 2.500 14 6 16 10 14zM14 4c4-2 7.500 1 8 5.500C21.500 14 18 16 14 14z'
]

type Pen = CanvasRenderingContext2D

/** The circle of the summons, of radius 1: rings, ticks, and two stars of seven points. */
function seal(c: Pen, r: number, turn: number, wide: number): void {
  c.lineWidth = wide * 1.6
  circle(c, 0, 0, r)
  c.stroke()
  c.lineWidth = wide * 0.7
  circle(c, 0, 0, r * 0.95)
  c.stroke()
  circle(c, 0, 0, r * 0.8)
  c.stroke()
  c.lineWidth = wide
  c.beginPath()
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * TAU + turn
    const from = i % 6 ? 0.9 : 0.83
    c.moveTo(Math.cos(a) * r * from, Math.sin(a) * r * from)
    c.lineTo(Math.cos(a) * r * 0.94, Math.sin(a) * r * 0.94)
  }
  for (const [side, size] of [
    [1, 0.8],
    [-1, 0.62]
  ]) {
    for (let i = 0; i <= 7; i++) {
      const a = ((i * 3) / 7) * TAU - side * turn * 1.6
      const [px, py] = [Math.cos(a) * r * size, Math.sin(a) * r * size]
      if (i) c.lineTo(px, py)
      else c.moveTo(px, py)
    }
  }
  c.stroke()
  c.lineWidth = wide * 1.6
  circle(c, 0, 0, r * 0.4)
  c.stroke()
  c.lineWidth = wide * 4
  c.setLineDash([r * 0.12, r * 0.06])
  c.lineDashOffset = turn * r * 0.7
  circle(c, 0, 0, r * 0.34)
  c.stroke()
  c.setLineDash([])
}

/** Chaldea: the globe of its great hall between turning rings, and the circle where the Servants are summoned. */
export const chaldea: SceneLook = {
  make({ c, w, h, light, emblem, look: eye }) {
    const look = light ? LIGHT : DARK
    const glow = light ? 'source-over' : 'lighter'
    const [x, y, r] = [w * 0.8, h * 0.34, h * 0.15]
    const horizon = h * 0.76
    const spot = { x: w * 0.57, y: h * 0.885, wide: Math.min(w * 0.36, h * 0.62), flat: 0.24 }
    const sky = linear(
      c,
      [0, 0, 0, horizon],
      [
        [0, look.sky[0]],
        [0.4, look.sky[1]],
        [0.8, look.sky[2]],
        [1, look.sky[3]]
      ]
    )
    const ground = linear(
      c,
      [0, horizon, 0, h],
      [
        [0, look.floor[0]],
        [1, look.floor[1]]
      ]
    )
    const halo = radial(
      c,
      [x, y, r * 0.6, r * 4.4],
      [
        [0, `rgba(${look.halo},${light ? 0.9 : 0.62})`],
        [0.3, `rgba(${look.halo},${light ? 0.45 : 0.2})`],
        [1, `rgba(${look.halo},0)`]
      ]
    )
    const globe = radial(
      c,
      [x - r * 0.25, y + r * 0.3, 0, r * 1.5],
      [
        [0, look.globe[0]],
        [0.25, look.globe[1]],
        [0.65, look.globe[2]],
        [1, look.globe[3]]
      ]
    )
    const puff = radial(
      c,
      [0, 0, 0, 1],
      [
        [0, `rgba(${look.cloud},1)`],
        [0.5, `rgba(${look.cloud},.5)`],
        [1, `rgba(${look.cloud},0)`]
      ]
    )
    const cardEdge = linear(
      c,
      [-1, -1.6, 1, 1.6],
      [
        [0, look.card[0]],
        [0.5, look.card[1]],
        [1, look.card[2]]
      ]
    )
    const cardIn = linear(
      c,
      [0, -1.6, 0, 1.6],
      [
        [0, look.cardIn[0]],
        [1, look.cardIn[1]]
      ]
    )
    const marks = CLASSES.map((d) => new Path2D(d))

    // points of the land on the globe, all as far from each other
    const land = many(1500, (i) => {
      const up = 1 - (2 * (i + 0.5)) / 1500
      const around = i * Math.PI * (3 - Math.sqrt(5))
      const flat = Math.sqrt(1 - up * up)
      return {
        up,
        around,
        flat,
        seen: noise(Math.cos(around) * flat * 2 + 9, up * 2 + 9, Math.sin(around) * flat * 2 + 9)
      }
    }).filter((p) => p.seen > 0.52)

    // the walls: columns of stripes at different depths, nearer at the sides of the page
    const columns = 22
    const edges = many(columns + 1, (i) => {
      const k = (i / columns) * 2 - 1
      return {
        x: w * (0.5 + k * 0.54),
        away: 0.42 + Math.abs(k) ** 1.5 * 0.75 + (i % 2 ? 0.1 : -0.06)
      }
    })
    const stripes = 26
    const wallY = (away: number, i: number): number =>
      horizon - h * 0.02 - (i / stripes) * h * 1.15 * away + (away - 0.4) * h * 0.09

    const rings = [
      { far: 1.42, wide: 0.1, speed: 0.31, tilt: 0.5 },
      { far: 1.78, wide: 0.12, speed: -0.23, tilt: -0.7 },
      { far: 2.15, wide: 0.13, speed: 0.17, tilt: 1.3 },
      { far: 2.6, wide: 0.1, speed: -0.11, tilt: 0.06 }
    ]
    const panes = many(13, () => ({
      at: random(0, TAU),
      far: random(2.4, 4.6),
      size: random(0.13, 0.3),
      speed: random(0.03, 0.09),
      tilt: random(-0.5, 0.5),
      seed: random(0, 99)
    }))
    const cards = many(9, (i) => ({
      x: random(0.02, 0.98),
      y: random(0, 1),
      size: random(0.016, 0.034) * h,
      speed: random(0.008, 0.02),
      turn: random(0.25, 0.6),
      seed: random(0, 99),
      of: i % CLASSES.length
    }))
    const motes = many(120, () => ({
      a: random(0, TAU),
      far: Math.sqrt(random(0, 1)) * 1.5,
      y: random(0, 1),
      size: random(0.8, 3),
      speed: random(0.04, 0.13),
      of: Math.floor(random(0, 3))
    }))
    const clouds = many(13, (i) => ({
      x: random(0, 1.4),
      y: horizon - random(-0.04, i < 7 ? 0.1 : 0.42) * h,
      size: random(0.08, 0.17) * h,
      speed: random(0.002, 0.006),
      puffs: many(9, (k) => ({
        x: (k - 4) * random(0.4, 0.65),
        y: -random(0, 0.9) * (1 - Math.abs(k - 4) / 5),
        r: random(0.6, 1.2) * (1 - Math.abs(k - 4) / 9)
      }))
    }))
    const flakes = many(70, () => ({
      x: random(0, 1),
      y: random(0, 1),
      near: random(0.2, 1),
      seed: random(0, 99)
    }))

    const cloud = (p: (typeof clouds)[number], s: number, seen: number): void => {
      c.fillStyle = puff
      c.globalAlpha = seen
      const px = wrap(p.x + s * p.speed, 1.5) * w - 0.25 * w
      for (const b of p.puffs) {
        c.save()
        c.translate(px + b.x * p.size, p.y + b.y * p.size)
        c.scale(b.r * p.size, b.r * p.size * 0.8)
        c.fillRect(-1, -1, 2, 2)
        c.restore()
      }
      c.globalAlpha = 1
    }

    const card = (of: number, size: number, turn: number): void => {
      const flip = Math.cos(turn)
      c.scale(size * (Math.abs(flip) < 0.04 ? 0.04 : flip), size)
      c.fillStyle = cardEdge
      c.fillRect(-1, -1.6, 2, 3.2)
      c.fillStyle = cardIn
      c.fillRect(-0.86, -1.46, 1.72, 2.92)
      c.strokeStyle = look.card[1]
      c.lineWidth = 0.04
      c.strokeRect(-0.76, -1.36, 1.52, 2.72)
      circle(c, 0, 0, 0.62)
      c.stroke()
      c.fillStyle = look.card[1]
      // the mark is not mirrored on the other side
      c.scale(Math.sign(flip) * 0.042, 0.042)
      c.translate(-12, -12)
      c.fill(marks[of], 'evenodd')
    }

    /** Half of the rings: the one behind the globe or the one before it. */
    const gyro = (s: number, before: boolean): void => {
      for (const o of rings) {
        const lean = Math.sin(s * o.speed + o.tilt * 3)
        const flat = Math.max(0.03, Math.abs(lean))
        const near = lean > 0 === before
        c.save()
        c.translate(x, y)
        c.rotate(o.tilt + s * o.speed * 0.4)
        const [from, to] = near ? [0, Math.PI] : [Math.PI, TAU]
        const thick = r * o.wide
        for (const [k, wide, colour] of [
          [1, thick, look.ring[0]],
          [1, thick * 0.62, look.ring[1]],
          [1.02, thick * 0.12, look.ring[2]]
        ] as const) {
          c.strokeStyle = colour
          c.lineWidth = wide
          c.beginPath()
          c.ellipse(0, 0, o.far * r * k, o.far * r * flat * k, 0, from, to)
          c.stroke()
        }
        // notches that show how it turns
        c.strokeStyle = look.ring[2]
        c.lineWidth = thick * 0.5
        c.setLineDash([r * 0.02, r * 0.2])
        c.lineDashOffset = -s * r * o.speed * 1.5
        c.beginPath()
        c.ellipse(0, 0, o.far * r, o.far * r * flat, 0, from, to)
        c.stroke()
        c.setLineDash([])
        c.restore()
      }
    }

    return (s) => {
      const beat = wrap(s, BEAT)
      const n = Math.floor(s / BEAT)
      const lights = LIGHTS[wrap(n, LIGHTS.length)]
      // how strong the light of the summons is
      const burst = beat < OPEN ? 0 : Math.exp(-(beat - OPEN) * 0.75)
      const gather = Math.min(1, beat / OPEN)

      c.fillStyle = sky
      c.fillRect(0, 0, w, horizon + 2)
      if (light) {
        layer(c, eye, 4, () => clouds.slice(7).forEach((p) => cloud(p, s, 0.7)))
      } else {
        // the hall: waves of light go over the stripes
        layer(c, eye, 5, () => {
          c.lineWidth = h * 0.011
          for (let i = 0; i < columns; i++) {
            const [a, b] = [edges[i], edges[i + 1]]
            const lit = noise(i * 0.42 - s * 0.35, s * 0.12)
            c.strokeStyle = lit > 0.56 ? look.wall[0] : look.wall[1]
            c.globalAlpha = 0.18 + 0.42 * lit * lit + burst * 0.16
            c.beginPath()
            for (let k = 0; k < stripes; k++) {
              c.moveTo(a.x, wallY(a.away, k))
              c.lineTo(b.x, wallY(b.away, k))
            }
            c.stroke()
          }
          c.globalAlpha = 1
        })
      }

      layer(c, eye, 8, () => {
        c.globalCompositeOperation = glow
        c.fillStyle = halo
        c.globalAlpha = 0.85 + 0.15 * Math.sin(s * 0.8)
        c.fillRect(x - r * 4.4, y - r * 4.4, r * 8.8, r * 8.8)
        c.globalCompositeOperation = 'source-over'
        c.globalAlpha = 1
        if (light) {
          // the band of light in the sky
          for (const [k, wide, seen] of [
            [3.5, 0.6, 0.16],
            [3.5, 0.3, 0.3],
            [3.5, 0.08, 0.95]
          ]) {
            c.strokeStyle = '#ffffff'
            c.globalAlpha = seen
            c.lineWidth = r * wide
            circle(c, x, y, r * k)
            c.stroke()
          }
          c.globalAlpha = 1
        }
      })

      // panes of light, behind and before the globe
      const pane = (before: boolean): void => {
        for (const p of panes) {
          const a = p.at + s * p.speed
          if (Math.sin(a) > 0 !== before) continue
          c.save()
          c.translate(
            x + Math.cos(a) * r * p.far * 1.25,
            y + Math.sin(a) * r * p.far * 0.42 + Math.sin(s * 0.5 + p.seed) * 8
          )
          c.rotate(p.tilt)
          c.transform(0.25 + 0.75 * Math.abs(Math.cos(s * 0.35 + p.seed)), 0.18, 0, 1, 0, 0)
          c.fillStyle = look.pane
          c.globalAlpha = (light ? 0.55 : 0.35) + 0.3 * noise(p.seed, s * 0.9)
          const size = r * p.size * (before ? 1.35 : 1)
          c.fillRect(-size, -size * 1.4, size * 2, size * 2.8)
          c.strokeStyle = light ? look.seal : look.land
          c.lineWidth = 1
          c.globalAlpha *= 0.9
          c.strokeRect(-size, -size * 1.4, size * 2, size * 2.8)
          c.restore()
        }
      }
      layer(c, eye, 12, () => pane(false))
      layer(c, eye, 14, () => {
        gyro(s, false)
        c.globalAlpha = 1
        c.fillStyle = globe
        circle(c, x, y, r)
        c.fill()
        c.fillStyle = look.land
        for (const p of land) {
          const a = p.around + s * 0.16
          const deep = Math.sin(a) * p.flat
          if (deep < -0.1) continue
          const size = r * 0.019 * (0.6 + 0.5 * deep)
          c.globalAlpha = 0.18 + 0.6 * Math.max(0, deep)
          c.fillRect(x + Math.cos(a) * p.flat * r - size, y - p.up * r - size, size * 2, size * 2)
        }
        c.globalAlpha = 1
        if (emblem.complete && emblem.naturalWidth > 0) {
          const size = r * 2.3
          c.drawImage(emblem, x - size / 2, y - size / 2, size, size)
        }
        gyro(s, true)
      })
      layer(c, eye, 18, () => pane(true))
      c.globalAlpha = 1

      if (light) layer(c, eye, 10, () => clouds.slice(0, 7).forEach((p) => cloud(p, s, 0.95)))

      // the floor, with the light of the globe on it
      c.fillStyle = ground
      c.globalAlpha = light ? 0.86 : 1
      c.fillRect(0, horizon, w, h - horizon)
      c.globalAlpha = 1
      layer(c, eye, 16, () => {
        c.strokeStyle = look.seal
        c.lineWidth = 1
        c.globalAlpha = light ? 0.22 : 0.16
        c.beginPath()
        for (let i = -9; i <= 9; i++) {
          c.moveTo(spot.x + i * w * 0.055, horizon)
          c.lineTo(spot.x + i * w * 0.2, h + 20)
        }
        for (let i = 1; i < 7; i++) {
          const py = horizon + (h - horizon) * (i / 6) ** 1.8
          c.moveTo(-60, py)
          c.lineTo(w + 60, py)
        }
        c.stroke()
        c.globalAlpha = 1
      })

      // the circle, brighter as the summons comes near
      layer(c, eye, 20, () => {
        c.save()
        c.translate(spot.x, spot.y)
        c.scale(1, spot.flat)
        c.globalCompositeOperation = glow
        c.fillStyle = radial(
          c,
          [0, 0, 0, spot.wide * 1.25],
          [
            [0, `${lights[0]}${light ? 'aa' : '88'}`],
            [1, `${lights[0]}00`]
          ]
        )
        c.globalAlpha = 0.25 + 0.3 * gather + burst * 0.45
        circle(c, 0, 0, spot.wide * 1.25)
        c.fill()
        c.globalCompositeOperation = 'source-over'
        c.strokeStyle = look.seal
        c.globalAlpha = 0.6 + 0.4 * Math.max(burst, gather ** 3)
        seal(c, spot.wide, s * 0.1 + gather ** 3 * 0.5, 2.2)
        c.restore()
        c.globalAlpha = 1

        c.globalCompositeOperation = glow
        if (beat < OPEN) {
          // three lights run around it, faster and closer
          for (let i = 0; i < 3; i++) {
            for (let t = 0; t < 14; t++) {
              const at = Math.max(0, beat - t * 0.022)
              const k = at / OPEN
              const a = (i * TAU) / 3 + at * 1.2 + k ** 3 * 11
              const far = spot.wide * (0.95 - 0.55 * k)
              c.globalAlpha = Math.min(1, beat * 1.5) * (1 - t / 14)
              c.fillStyle = lights[i]
              circle(
                c,
                spot.x + Math.cos(a) * far,
                spot.y + Math.sin(a) * far * spot.flat - h * (0.03 + 0.11 * k),
                h * 0.0095 * (1 - t / 18)
              )
              c.fill()
            }
          }
        } else {
          const after = beat - OPEN
          // the ring opens in three, and they climb
          for (let i = 0; i < 3; i++) {
            const k = Math.min(1, Math.max(0, (after - i * 0.14) / 1.5))
            if (k <= 0 || k >= 1) continue
            const ease = 1 - (1 - k) ** 3
            c.strokeStyle = lights[i]
            c.lineWidth = h * 0.012 * (1 - k) + 1
            c.globalAlpha = 1 - k
            c.beginPath()
            c.ellipse(
              spot.x,
              spot.y - h * (0.14 + 0.2 * i * ease),
              spot.wide * (0.2 + (1.15 - i * 0.2) * ease),
              spot.wide * spot.flat * (0.2 + (1.15 - i * 0.2) * ease),
              0,
              0,
              TAU
            )
            c.stroke()
          }
          // the pillar of light
          const seen = Math.min(1, after * 5) * burst
          if (seen > 0.02)
            for (const [wide, strong, i] of [
              [0.42, 0.35, 0],
              [0.24, 0.5, 1],
              [0.1, 0.9, 2]
            ]) {
              const half = spot.wide * wide * (0.9 + 0.1 * noise(s * 6, i))
              c.fillStyle = linear(
                c,
                [spot.x - half, 0, spot.x + half, 0],
                [
                  [0, `${lights[i]}00`],
                  [0.5, i === 2 ? '#ffffff' : lights[i]],
                  [1, `${lights[i]}00`]
                ]
              )
              c.globalAlpha = seen * strong
              c.fillRect(spot.x - half, 0, half * 2, spot.y)
            }
        }
        c.globalCompositeOperation = 'source-over'

        // and the card of a class comes out of it
        const shown = beat - OPEN - 0.25
        if (shown > 0 && shown < 6.6) {
          const up = 1 - Math.exp(-shown * 1.5)
          c.save()
          c.globalAlpha = Math.min(1, shown * 2, (6.6 - shown) / 1.4)
          c.translate(spot.x, spot.y - h * 0.3 * up + Math.sin(s * 1.4) * 5)
          card(wrap(n * 3, CLASSES.length), h * 0.058, 7 * Math.exp(-shown * 0.9) + shown * 0.5)
          c.restore()
        }
        c.globalAlpha = 1
      })

      // the light that rises from the circle
      c.globalCompositeOperation = glow
      layer(c, eye, 24, () => {
        for (const p of motes) {
          const k = wrap(p.y + s * p.speed * (1 + burst), 1)
          c.globalAlpha = Math.sin(k * Math.PI) * 0.85
          c.fillStyle = look.mote[p.of]
          circle(
            c,
            spot.x + Math.cos(p.a + s * 0.12) * spot.wide * p.far,
            spot.y + Math.sin(p.a + s * 0.12) * spot.wide * spot.flat * p.far - k * h * 0.62,
            p.size
          )
          c.fill()
        }
      })
      c.globalCompositeOperation = 'source-over'

      // cards of the classes, lost in the air
      layer(c, eye, 32, () => {
        for (const p of cards) {
          c.save()
          c.translate(
            p.x * w + Math.sin(s * 0.3 + p.seed) * 24,
            wrap(p.y - s * p.speed, 1.2) * h - h * 0.1
          )
          c.rotate(Math.sin(s * 0.25 + p.seed) * 0.35)
          c.globalAlpha = 0.8
          card(p.of, p.size, s * p.turn + p.seed)
          c.restore()
        }
      })

      // the snow of the mountain outside
      layer(c, eye, 42, () => {
        c.fillStyle = '#ffffff'
        for (const p of flakes) {
          c.globalAlpha = (light ? 0.9 : 0.45) * p.near
          circle(
            c,
            wrap(p.x + s * 0.012 * p.near + Math.sin(s * 0.4 + p.seed) * 0.01, 1) * w,
            wrap(p.y + s * 0.045 * p.near, 1) * h,
            0.8 + p.near * 2.2
          )
          c.fill()
        }
      })
      c.globalAlpha = 1
    }
  },
  ms: 950,
  // a Rayshift: the page closes in a tunnel of light, and opens on the other side
  change({ c, w, h, light }, k) {
    const [deep, line, gold] = light
      ? ['#dbe8fa', '#1d5fc4', '#b8891c']
      : ['#04123a', '#7fdcff', '#f6cf66']
    const [x, y] = [w / 2, h / 2]
    const far = Math.hypot(w, h) / 2 + 40
    const shut = k < 0.45 ? k / 0.45 : k < 0.58 ? 1 : 1 - (k - 0.58) / 0.42
    const hole = far * (1 - shut) ** 1.6
    c.fillStyle = deep
    c.beginPath()
    c.rect(0, 0, w, h)
    c.arc(x, y, hole, 0, TAU, true)
    c.fill('evenodd')
    // the lights that go by
    c.lineCap = 'round'
    for (let i = 0; i < 90; i++) {
      const a = i * 2.399
      const from = hole + wrap(i * 0.618 + k * 2.4, 1) ** 2 * (far - hole)
      const to = Math.min(far, from + 20 + (from / far) * 150)
      c.strokeStyle = i % 5 ? line : gold
      c.globalAlpha = shut * (0.35 + 0.65 * (from / far))
      c.lineWidth = 1 + (from / far) * 3
      c.beginPath()
      c.moveTo(x + Math.cos(a) * from, y + Math.sin(a) * from)
      c.lineTo(x + Math.cos(a) * to, y + Math.sin(a) * to)
      c.stroke()
    }
    c.lineCap = 'butt'
    c.globalAlpha = 1
    // the circle at the mouth of the tunnel
    c.save()
    c.translate(x, y)
    c.strokeStyle = gold
    seal(c, Math.max(hole * 1.08, h * 0.16 * shut), k * 2.4, 2.4)
    c.restore()
  }
}
