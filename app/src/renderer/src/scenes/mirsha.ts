import { circle, layer, linear, many, noise, radial, random, TAU, wrap } from './draw'
import type { SceneLook } from './types'

const DARK = {
  sky: ['#05061c', '#141452', '#3b2f86', '#8a6fc4'],
  star: '#ffffff',
  haze: ['#6f5be0', '#2f7be8', '#c98be0'],
  planet: ['#b9a4ff', '#5a3cc0', '#170c4a'],
  rim: '#d9ccff',
  halo: '142,120,255',
  cloud: '196,184,255',
  tower: ['#8ea2ee', '#dfe8ff', '#6f7fd6'],
  seam: '#7fe9ff',
  far: '#3a3784',
  hill: '#24266b',
  near: '#12143f',
  blade: '#2f3d86',
  flower: '#dfe6ff',
  gold: '#f0d49a',
  ribbon: ['#7fe9ff', '#5a8cff', '#d08bff'],
  shard: ['#bff6ff', '#4a7bff', '#2a3fb0']
}
const LIGHT: typeof DARK = {
  sky: ['#3f9fea', '#7cc4f6', '#c3e5fb', '#fdf6e4'],
  star: '#ffffff',
  haze: ['#ffffff', '#dff3ff', '#fff4d6'],
  planet: ['#ffffff', '#c9e4fa', '#8fc2ec'],
  rim: '#ffffff',
  halo: '255,255,255',
  cloud: '255,255,255',
  tower: ['#b9d4ec', '#ffffff', '#93b8dc'],
  seam: '#39a9ee',
  far: '#a9cde4',
  hill: '#93c9a4',
  near: '#6cb079',
  blade: '#4f9a62',
  flower: '#ffffff',
  gold: '#b08428',
  ribbon: ['#2fa7ea', '#4f7fe6', '#c66fd0'],
  shard: ['#ffffff', '#7fd0fb', '#3f86e0']
}
/** Seconds between a burst of the star in the logo and the next one. */
const BEAT = 6
const BURST = 1.4

type Pen = CanvasRenderingContext2D

/** The four-pointed star of the logo. */
function star(c: Pen, x: number, y: number, r: number, tall = 1.45): void {
  const [a, b] = [r * tall, r * 0.1]
  c.beginPath()
  c.moveTo(x, y - a)
  c.quadraticCurveTo(x + b, y - b, x + r, y)
  c.quadraticCurveTo(x + b, y + b, x, y + a)
  c.quadraticCurveTo(x - b, y + b, x - r, y)
  c.quadraticCurveTo(x - b, y - b, x, y - a)
  c.fill()
}

/** A line of hills from edge to edge, as the height of each step. */
const hills = (w: number, step: number, tall: number, seed: number): number[] =>
  many(Math.ceil((w + 200) / step) + 1, (i) => {
    const x = (i * step) / 260
    return tall * (noise(x + seed, seed) * 0.8 + noise(x * 3 + seed, seed + 5) * 0.2)
  })

/** Mirsha: the meadow under the white tower, and the star of the logo with its golden orbits. */
export const mirsha: SceneLook = {
  make({ c, w, h, light, emblem, look: eye }) {
    const look = light ? LIGHT : DARK
    const [x, y, r] = [w * 0.82, h * 0.31, h * 0.17]
    const ground = h * 0.82
    const glow = light ? 'source-over' : 'lighter'
    const sky = linear(
      c,
      [0, 0, 0, ground],
      [
        [0, look.sky[0]],
        [0.4, look.sky[1]],
        [0.78, look.sky[2]],
        [1, look.sky[3]]
      ]
    )
    const planetX = w * 0.44
    const planetY = h * 0.1
    const planetR = h * 0.24
    const planet = radial(
      c,
      [planetX + planetR * 0.45, planetY + planetR * 0.5, 0, planetR * 1.7],
      [
        [0, look.planet[0]],
        [0.4, look.planet[1]],
        [1, look.planet[2]]
      ]
    )
    const halo = radial(
      c,
      [x, y, 0, r * 4],
      [
        [0, `rgba(${look.halo},${light ? 0.75 : 0.5})`],
        [0.35, `rgba(${look.halo},${light ? 0.35 : 0.2})`],
        [1, `rgba(${look.halo},0)`]
      ]
    )
    const puff = radial(
      c,
      [0, 0, 0, 1],
      [
        [0, `rgba(${look.cloud},1)`],
        [0.45, `rgba(${look.cloud},.55)`],
        [1, `rgba(${look.cloud},0)`]
      ]
    )
    const hazes = look.haze.map((colour) =>
      radial(
        c,
        [0, 0, 0, 1],
        [
          [0, `${colour}${light ? '40' : '48'}`],
          [1, `${colour}00`]
        ]
      )
    )
    const stars = many(170, () => ({
      x: random(0, w),
      y: random(0, ground * 0.92),
      size: random(0.5, 1.8),
      seed: random(0, 99)
    }))
    const sparks = many(14, () => ({
      x: random(0.05, 0.98) * w,
      y: random(0.03, 0.6) * h,
      size: random(3, 9),
      seed: random(0, 99)
    }))
    const clouds = many(7, (i) => ({
      x: random(0, 1.3),
      y: random(0.1, 0.72),
      size: random(0.07, 0.16) * h * (1 + i * 0.06),
      speed: random(0.003, 0.009),
      puffs: many(9, (k) => ({
        x: (k - 4) * random(0.5, 0.8),
        y: random(-0.35, 0.2) * (1 - Math.abs(k - 4) / 6),
        r: random(0.7, 1.35) * (1 - Math.abs(k - 4) / 9)
      }))
    }))
    const step = 14
    const ridges = [
      { line: hills(w, step, h * 0.17, 3), base: ground - h * 0.03, fill: look.far, depth: 7 },
      { line: hills(w, step, h * 0.12, 21), base: ground + h * 0.03, fill: look.hill, depth: 13 },
      { line: hills(w, step, h * 0.09, 47), base: ground + h * 0.13, fill: look.near, depth: 24 }
    ]
    const front = ridges[2]
    const topOf = (px: number): number =>
      front.base -
      front.line[Math.max(0, Math.min(front.line.length - 1, Math.round((px + 100) / step)))]
    const grass = many(Math.round(w / 5), () => {
      const px = random(-40, w + 40)
      return { x: px, y: topOf(px) + random(-2, 26), tall: random(10, 34), seed: random(0, 9) }
    })
    const flowers = many(Math.round(w / 26), () => {
      const px = random(-40, w + 40)
      return {
        x: px,
        y: topOf(px) + random(0, h * 0.09),
        tall: random(16, 40),
        size: random(2.5, 6),
        seed: random(0, 9)
      }
    })
    const petals = many(54, () => ({
      x: random(0, 1),
      y: random(0, 1),
      near: random(0.25, 1),
      turn: random(0, TAU),
      speed: random(0.012, 0.034)
    }))
    const shards = many(12, () => ({
      at: random(0, TAU),
      far: random(1.7, 3.1),
      size: random(9, 26),
      tilt: random(-0.6, 0.6),
      speed: random(0.05, 0.12)
    }))

    /** The tower leans to the left, wider at its foot; `k` goes from the foot to above the page. */
    const foot = { x: w * 0.63, y: ground + h * 0.04, wide: h * 0.1 }
    const at = (k: number): { x: number; y: number; wide: number } => ({
      x: foot.x - h * 0.17 * k,
      y: foot.y - h * 1.02 * k,
      wide: foot.wide * (1 - 0.72 * k)
    })
    const wall = linear(
      c,
      [foot.x - foot.wide, 0, foot.x + foot.wide * 0.9, 0],
      [
        [0, look.tower[0]],
        [0.42, look.tower[1]],
        [1, look.tower[2]]
      ]
    )
    const band = (from: number, to: number, left: number, right: number): void => {
      const [a, b] = [at(from), at(to)]
      c.beginPath()
      c.moveTo(a.x + a.wide * left, a.y)
      c.lineTo(b.x + b.wide * left, b.y)
      c.lineTo(b.x + b.wide * right, b.y)
      c.lineTo(a.x + a.wide * right, a.y)
      c.closePath()
    }
    const tower = (s: number): void => {
      // wings of stone at its sides, as on the palace of the game
      for (const [side, up, long] of [
        [-1, 0.1, 0.34],
        [1, 0.06, 0.3],
        [-1, 0.34, 0.26],
        [1, 0.38, 0.22]
      ]) {
        const [a, b] = [at(up), at(up + long)]
        c.beginPath()
        c.moveTo(a.x + side * a.wide * 0.5, a.y)
        c.quadraticCurveTo(
          a.x + side * a.wide * 1.7,
          (a.y + b.y) / 2,
          b.x + side * b.wide * 1.25,
          b.y - h * 0.05
        )
        c.quadraticCurveTo(
          b.x + side * b.wide * 0.8,
          (a.y + b.y) / 2,
          b.x + side * b.wide * 0.4,
          b.y
        )
        c.closePath()
        c.fillStyle = side < 0 ? look.tower[1] : look.tower[2]
        c.globalAlpha = 0.85
        c.fill()
      }
      c.globalAlpha = 1
      band(0, 1, -0.5, 0.5)
      c.fillStyle = wall
      c.fill()
      band(0, 1, 0.12, 0.5)
      c.fillStyle = look.tower[2]
      c.globalAlpha = 0.45
      c.fill()
      // gold rings, and the light that climbs between them
      c.globalAlpha = 0.9
      c.fillStyle = look.gold
      for (let i = 1; i < 11; i++) {
        band(i / 11, i / 11 + 0.006, -0.56, 0.56)
        c.fill()
      }
      c.fillStyle = look.seam
      for (const side of [-0.2, 0.16])
        for (let i = 0; i < 11; i++) {
          const lit = Math.max(0, 1 - Math.abs(wrap(s * 0.9 + (side > 0 ? 4 : 0), 14) - i) / 2.2)
          band((i + 0.18) / 11, (i + 0.86) / 11, side, side + 0.07)
          c.globalAlpha = 0.28 + 0.72 * lit
          c.fill()
        }
      c.globalAlpha = 1
    }

    const orbits = [
      { far: 1.75, flat: 0.34, tilt: -0.42, speed: 0.22, wide: 2.4 },
      { far: 2.3, flat: 0.3, tilt: 0.34, speed: -0.16, wide: 1.4 },
      { far: 2.95, flat: 0.36, tilt: -0.12, speed: 0.1, wide: 1.8 }
    ]
    /** Half of the orbits: the one behind the mark or the one before it. */
    const rings = (s: number, before: boolean): void => {
      for (const o of orbits) {
        c.save()
        c.translate(x, y)
        c.rotate(o.tilt + Math.sin(s * 0.13 + o.far) * 0.07)
        c.strokeStyle = c.fillStyle = look.gold
        const [from, to] = before ? [0, Math.PI] : [Math.PI, TAU]
        for (const [k, wide, seen] of [
          [1, o.wide, 0.95],
          [0.94, 0.8, 0.5]
        ]) {
          c.globalAlpha = seen * (before ? 1 : 0.55)
          c.lineWidth = wide
          c.beginPath()
          c.ellipse(0, 0, o.far * r * k, o.far * r * o.flat * k, 0, from, to)
          c.stroke()
        }
        // what goes along: a star, a moon, a planet, each with its trail
        for (let i = 0; i < 3; i++) {
          const a = wrap(s * o.speed + (i * TAU) / 3 + o.far * 5, TAU)
          if (a < Math.PI !== before) continue
          const [px, py] = [Math.cos(a) * o.far * r, Math.sin(a) * o.far * r * o.flat]
          c.globalAlpha = before ? 1 : 0.7
          const size = r * (0.07 + Math.sin(a) * 0.018)
          if (i === 0) star(c, px, py, size * 1.7)
          else if (i === 1) {
            circle(c, px, py, size)
            c.arc(px + size * 0.5, py - size * 0.2, size * 0.8, 0, TAU, true)
            c.fill('evenodd')
          } else {
            circle(c, px, py, size * 0.7)
            c.fill()
          }
          c.lineWidth = o.wide + 1.4
          for (let t = 1; t < 9; t++) {
            c.globalAlpha = (1 - t / 9) * 0.5 * (before ? 1 : 0.5)
            const back = a - Math.sign(o.speed) * t * 0.05
            c.beginPath()
            c.ellipse(0, 0, o.far * r, o.far * r * o.flat, 0, back - 0.03, back + 0.03)
            c.stroke()
          }
        }
        c.restore()
      }
    }

    return (s) => {
      const beat = wrap(s, BEAT)
      const burst = beat / BURST
      const hit = Math.exp(-beat * 2.4)
      c.fillStyle = sky
      c.fillRect(0, 0, w, h)

      // stars at night; by day only a few glints
      c.fillStyle = look.star
      if (!light)
        for (const p of stars) {
          c.globalAlpha = 0.15 + 0.85 * noise(p.seed * 7, s * 0.6)
          c.fillRect(p.x - eye.x * 3, p.y - eye.y * 2, p.size, p.size)
        }
      for (const p of sparks) {
        const lit = noise(p.seed, s * 0.45) ** 3
        c.globalAlpha = lit * (light ? 0.9 : 1)
        star(c, p.x - eye.x * 4, p.y - eye.y * 3, p.size * (0.5 + lit))
      }
      c.globalAlpha = 1

      c.globalCompositeOperation = glow
      hazes.forEach((fill, i) => {
        const size = h * (0.62 + 0.1 * Math.sin(s * 0.11 + i * 2))
        c.save()
        c.translate(
          w * [0.3, 0.72, 0.95][i] + Math.sin(s * 0.07 + i) * 40,
          h * [0.35, 0.5, 0.16][i]
        )
        c.scale(size * 1.7, size)
        c.fillStyle = fill
        circle(c, 0, 0, 1)
        c.fill()
        c.restore()
      })
      c.globalCompositeOperation = 'source-over'

      // the other world, high over the page
      layer(c, eye, 4, () => {
        c.globalAlpha = light ? 0.5 : 0.95
        c.fillStyle = planet
        circle(c, planetX, planetY, planetR)
        c.fill()
        c.save()
        circle(c, planetX, planetY, planetR)
        c.clip()
        c.strokeStyle = look.rim
        for (let i = 0; i < 9; i++) {
          const py = planetY - planetR + (i / 9) * planetR * 2
          c.globalAlpha = 0.07 + 0.1 * noise(i * 3, s * 0.05)
          c.lineWidth = planetR * (0.04 + 0.08 * noise(i, 4))
          c.beginPath()
          for (let k = 0; k <= 12; k++)
            c.lineTo(
              planetX - planetR + (k / 6) * planetR,
              py + (noise(k / 3 + i * 7, s * 0.06) - 0.5) * planetR * 0.24
            )
          c.stroke()
        }
        c.restore()
        c.globalAlpha = light ? 0.7 : 0.8
        c.strokeStyle = look.rim
        c.lineWidth = 2.2
        c.beginPath()
        c.arc(planetX, planetY, planetR, -0.25, 1.75)
        c.stroke()
      })
      c.globalAlpha = 1

      // a falling star, one for each burst
      const fall = (beat - 2.4) / 0.9
      if (fall > 0 && fall < 1) {
        const n = Math.floor(s / BEAT)
        const [sx, sy] = [w * (0.3 + 0.5 * noise(n * 3.7, 1)), h * 0.3 * noise(n * 5.3, 2)]
        const [ex, ey] = [sx - fall * w * 0.26, sy + fall * h * 0.24]
        c.strokeStyle = linear(
          c,
          [ex, ey, ex + w * 0.09, ey - h * 0.083],
          [
            [0, look.star],
            [1, `${look.star}00`]
          ]
        )
        c.globalAlpha = Math.sin(fall * Math.PI)
        c.lineWidth = 2
        c.beginPath()
        c.moveTo(ex, ey)
        c.lineTo(ex + w * 0.09, ey - h * 0.083)
        c.stroke()
        c.globalAlpha = 1
      }

      const cloud = (p: (typeof clouds)[number], seen: number): void => {
        c.fillStyle = puff
        const px = wrap(p.x + s * p.speed, 1.5) * w - 0.25 * w
        c.globalAlpha = seen
        for (const b of p.puffs) {
          c.save()
          c.translate(px + b.x * p.size, p.y * h + b.y * p.size)
          c.scale(b.r * p.size * 1.25, b.r * p.size * 0.72)
          c.fillRect(-1, -1, 2, 2)
          c.restore()
        }
        c.globalAlpha = 1
      }
      layer(c, eye, 6, () => clouds.slice(0, 4).forEach((p) => cloud(p, light ? 0.6 : 0.13)))
      layer(c, eye, 9, () => tower(s))
      layer(c, eye, 12, () => clouds.slice(4).forEach((p) => cloud(p, light ? 0.75 : 0.17)))

      // the mark: star, letter and orbits
      layer(c, eye, 14, () => {
        c.globalCompositeOperation = glow
        c.globalAlpha = 0.7 + hit * 0.3
        c.fillStyle = halo
        c.fillRect(x - r * 4, y - r * 4, r * 8, r * 8)
        c.globalCompositeOperation = 'source-over'
        c.globalAlpha = 1
        rings(s, false)
        c.globalAlpha = 1
        if (emblem.complete && emblem.naturalWidth > 0) {
          const size = r * 2.1 * (1 + hit * 0.05)
          c.drawImage(emblem, x - size / 2, y - size / 2, size, size)
        }
        rings(s, true)
        // the burst: the star flares, and a wave goes away from it
        c.fillStyle = look.star
        c.globalAlpha = Math.min(1, hit * 1.1)
        star(c, x, y, r * (0.45 + hit * 1.9), 0.9)
        if (burst < 1) {
          c.strokeStyle = look.seam
          for (const late of [0, 0.16, 0.3]) {
            const k = (burst - late) / (1 - late)
            if (k <= 0) continue
            c.globalAlpha = (1 - k) * 0.8
            c.lineWidth = 6 * (1 - k) + 0.6
            circle(c, x, y, r * (0.8 + k * 4.4))
            c.stroke()
          }
        }
        c.globalAlpha = 1
      })

      // blades of light around it, as those of the heroes
      layer(c, eye, 20, () => {
        for (const p of shards) {
          const a = p.at + s * p.speed
          const [px, py] = [x + Math.cos(a) * r * p.far * 1.2, y + Math.sin(a) * r * p.far * 0.62]
          c.save()
          c.translate(px, py)
          c.rotate(p.tilt + Math.sin(s * 0.4 + p.at) * 0.25)
          const [long, thin] = [p.size, p.size * 0.26]
          c.globalAlpha = 0.55 + 0.45 * noise(p.at * 9, s * 0.8)
          for (const [side, colour] of [
            [-1, look.shard[1]],
            [1, look.shard[2]]
          ] as const) {
            c.fillStyle = colour
            c.beginPath()
            c.moveTo(0, -long)
            c.lineTo(thin * side, -long * 0.25)
            c.lineTo(0, long)
            c.closePath()
            c.fill()
          }
          c.strokeStyle = look.shard[0]
          c.lineWidth = 1
          c.beginPath()
          c.moveTo(0, -long)
          c.lineTo(0, long)
          c.stroke()
          c.restore()
        }
      })
      c.globalAlpha = 1

      // the meadow, and the wind that goes over it
      const wind = (px: number, seed: number): number =>
        (noise(px / 220 - s * 0.55, seed * 0.1 + s * 0.05) - 0.35) * 1.5
      const ridge = ({ line, base, fill }: (typeof ridges)[number]): void => {
        c.beginPath()
        c.moveTo(-100, h + 60)
        line.forEach((up, i) => c.lineTo(i * step - 100, base - up))
        c.lineTo(w + 120, h + 60)
        c.closePath()
        c.fillStyle = fill
        c.fill()
      }
      for (const one of ridges) layer(c, eye, one.depth, () => ridge(one))
      layer(c, eye, front.depth, () => {
        c.strokeStyle = look.blade
        c.lineWidth = 1.6
        c.beginPath()
        for (const g of grass) {
          const lean = wind(g.x, g.seed) * g.tall
          c.moveTo(g.x, g.y)
          c.quadraticCurveTo(g.x, g.y - g.tall * 0.6, g.x + lean, g.y - g.tall)
        }
        c.stroke()
        for (const f of flowers) {
          const [px, py] = [f.x + wind(f.x, f.seed) * f.tall * 0.8, f.y - f.tall]
          c.lineWidth = 1.2
          c.strokeStyle = look.blade
          c.beginPath()
          c.moveTo(f.x, f.y)
          c.quadraticCurveTo(f.x, f.y - f.tall * 0.6, px, py)
          c.stroke()
          c.fillStyle = look.flower
          for (let i = 0; i < 5; i++) {
            const a = (i * TAU) / 5 + f.seed
            c.beginPath()
            c.ellipse(
              px + Math.cos(a) * f.size * 0.8,
              py + Math.sin(a) * f.size * 0.6,
              f.size * 0.7,
              f.size * 0.42,
              a,
              0,
              TAU
            )
            c.fill()
          }
          c.fillStyle = look.gold
          circle(c, px, py, f.size * 0.34)
          c.fill()
        }
      })

      // a ribbon of water and light through the page
      c.globalCompositeOperation = glow
      layer(c, eye, 28, () => {
        for (let strand = 0; strand < 14; strand++) {
          const k = strand / 13
          c.beginPath()
          for (let px = -60; px <= w + 60; px += 24) {
            const q = px / w
            const turn = q * 6.4 - s * 0.55 + k * 1.7
            c.lineTo(
              px,
              h * (0.74 - q * 0.16) +
                Math.sin(turn) *
                  h *
                  0.075 *
                  (0.5 + noise(q * 2 - s * 0.16, 3)) *
                  Math.cos(k * 2.6 + q * 4)
            )
          }
          c.strokeStyle = look.ribbon[strand % 3]
          c.globalAlpha = strand % 5 === 0 ? 0.6 : 0.22
          c.lineWidth = strand % 5 === 0 ? 1.8 : 1
          c.stroke()
        }
      })
      c.globalCompositeOperation = 'source-over'

      // petals on the wind
      layer(c, eye, 40, () => {
        for (const p of petals) {
          const px = wrap(p.x + s * p.speed * (0.5 + p.near), 1.1) * w - 0.05 * w
          const py = wrap(p.y - s * p.speed * 0.35, 1.1) * h - 0.05 * h + Math.sin(s + p.turn) * 14
          c.save()
          c.translate(px, py)
          c.rotate(p.turn + s * 0.6)
          c.scale(1, 0.3 + 0.7 * Math.abs(Math.sin(s * 1.1 + p.turn)))
          c.globalAlpha = 0.35 + p.near * 0.55
          c.fillStyle = p.near > 0.8 ? look.gold : look.flower
          c.beginPath()
          c.ellipse(0, 0, 3 + p.near * 6, 1.5 + p.near * 2.8, 0, 0, TAU)
          c.fill()
          c.restore()
        }
      })
      c.globalAlpha = 1
    }
  },
  ms: 850,
  // four leaning panels cut in, as when the heroes chain their skills
  change({ c, w, h, light }, k) {
    const [fills, edges] = light
      ? [
          ['#eaf4fc', '#d3e9fa', '#eaf4fc', '#d3e9fa'],
          ['#1f7fd0', '#b08428']
        ]
      : [
          ['#0a0d24', '#141a48', '#0a0d24', '#141a48'],
          ['#7fe9ff', '#f0d49a']
        ]
    const lean = h * 0.22
    const wide = (w + lean) / 4
    for (let i = 0; i < 4; i++) {
      const q = Math.max(0, Math.min(1, (k - i * 0.07) / 0.72))
      if (q <= 0 || q >= 1) continue
      // in from above and out below, the next one the other way round
      const ease = q < 0.5 ? (1 - (1 - q * 2) ** 3 - 1) * h * 1.05 : (q * 2 - 1) ** 3 * h * 1.05
      const down = i % 2 ? -ease : ease
      const left = i * wide - lean
      c.save()
      c.translate(0, down)
      c.beginPath()
      c.moveTo(left + lean, 0)
      c.lineTo(left + lean + wide + 1, 0)
      c.lineTo(left + wide + 1, h)
      c.lineTo(left, h)
      c.closePath()
      c.fillStyle = fills[i]
      c.fill()
      c.lineWidth = 5
      c.strokeStyle = edges[i % 2]
      c.beginPath()
      c.moveTo(left + lean, 0)
      c.lineTo(left, h)
      c.stroke()
      c.restore()
    }
    // and the star where they meet
    const flash = 1 - Math.abs(k - 0.45) / 0.3
    if (flash > 0) {
      c.globalAlpha = flash
      c.fillStyle = edges[1]
      star(c, w / 2, h / 2, Math.min(w, h) * 0.16 * flash)
      c.globalAlpha = 1
    }
  }
}
