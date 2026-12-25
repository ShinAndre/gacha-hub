import { circle, layer, many, noise, radial, random, TAU, wrap } from './draw'
import type { SceneLook } from './types'

const HOURS = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI']
const DARK = {
  air: ['#5a130c', '#270a07', '#120606'],
  gear: '#3c0f0b',
  gearNear: '#4c140e',
  young: '#ffd257aa',
  old: '#ff6a14aa',
  gone: '#c2160a00',
  face: '#180807',
  rim: '#e6a521',
  line: '#b5201d',
  hours: '#f0b434',
  hand: '#f8ead2',
  second: '#ff3a24',
  big: '#ffb13b',
  small: '#ff5a1c'
}
const LIGHT: typeof DARK = {
  air: ['#ffd49a', '#f6dfb9', '#f4e8d4'],
  gear: '#e0c199',
  gearNear: '#d6b184',
  young: '#ffb52ecc',
  old: '#f0521caa',
  gone: '#f0521c00',
  face: '#fff8ea',
  rim: '#a5271a',
  line: '#d99a1c',
  hours: '#8c1d12',
  hand: '#3a120c',
  second: '#d9260f',
  big: '#e8700f',
  small: '#cf3010'
}

/** The clock that burns, at the real time, with the gears that move it. */
export const mephisto: SceneLook = {
  make({ c, w, h, light, look: eye }) {
    const look = light ? LIGHT : DARK
    const glow = light ? 'multiply' : 'lighter'
    const [x, y, r] = [w * 0.86, h * 0.26, h * 0.2]
    const air = radial(
      c,
      [x, y, 0, w * 0.65],
      [
        [0, look.air[0]],
        [0.5, look.air[1]],
        [1, look.air[2]]
      ]
    )
    const embers = many(120, () => ({
      x: random(0, w),
      y: random(0, h),
      speed: random(25, 90),
      size: random(0.8, 3.4),
      phase: random(0, TAU)
    }))
    const flames = many(60, () => ({
      at: random(0, 1),
      phase: random(0, 1),
      speed: random(0.5, 0.9),
      tall: random(0.4, 1)
    }))
    const turned = (cx: number, cy: number, angle: number, draw: () => void): void => {
      c.save()
      c.translate(cx, cy)
      c.rotate(angle)
      draw()
      c.restore()
    }
    const gear = (
      cx: number,
      cy: number,
      size: number,
      teeth: number,
      angle: number,
      colour: string
    ): void =>
      turned(cx, cy, angle, () => {
        c.fillStyle = colour
        c.beginPath()
        for (let i = 0; i < teeth * 4; i++) {
          const q = (i * TAU) / (teeth * 4)
          const k = i % 4 < 2 ? size : size * 0.86
          c.lineTo(Math.cos(q) * k, Math.sin(q) * k)
        }
        c.closePath()
        c.moveTo(size * 0.55, 0)
        c.arc(0, 0, size * 0.55, 0, TAU, true)
        c.fill('evenodd')
        for (let i = 0; i < 5; i++) {
          c.rotate(TAU / 5)
          c.fillRect(-size * 0.05, size * 0.1, size * 0.1, size * 0.5)
        }
        circle(c, 0, 0, size * 0.16)
        c.fill()
      })
    const hand = (angle: number, long: number, wide: number, colour: string): void =>
      turned(x, y, angle, () => {
        c.fillStyle = colour
        c.beginPath()
        c.moveTo(-wide * r, r * 0.1)
        c.lineTo(0, -r * long)
        c.lineTo(wide * r, r * 0.1)
        c.fill()
      })
    return (s) => {
      c.fillStyle = air
      c.fillRect(0, 0, w, h)
      const now = new Date()
      const part = now.getMilliseconds() / 1000
      // every second is a tick: a quick turn, then nothing
      const tick = Math.floor(s) + Math.min(1, (s % 1) * 7)
      layer(c, eye, 14, () => {
        gear(x - r * 1.75, y + r * 1.3, r * 1.1, 16, (tick * TAU) / 64, look.gear)
        gear(x + r * 1.15, y - r * 1.1, r * 0.62, 13, (-tick * TAU) / 52, look.gear)
        gear(x - r * 0.1, y + r * 2, r * 0.9, 11, (tick * TAU) / 44 + 0.2, look.gearNear)
        gear(w * 0.1, h * 0.95, r * 0.95, 20, (tick * TAU) / 80, look.gear)
        gear(w * 0.3, h * 0.08, r * 0.42, 12, (-tick * TAU) / 48, look.gear)
      })
      c.translate(-eye.x * 26, -eye.y * 14)
      // the fire lights what is around, never the same
      const heat = 0.75 + 0.25 * noise(s * 6, 2)
      c.globalAlpha = heat
      c.globalCompositeOperation = glow
      c.fillStyle = radial(
        c,
        [x, y - r * 0.7, 0, r * 2.1],
        [
          [0, light ? '#ffb45488' : '#a8300f99'],
          [1, look.gone]
        ]
      )
      c.fillRect(x - r * 2.1, y - r * 2.8, r * 4.2, r * 4.2)
      c.globalAlpha = 1
      for (const f of flames) {
        const life = (f.phase + s * f.speed) % 1
        const a = -Math.PI * (0.18 + 0.64 * f.at)
        const fx =
          x + Math.cos(a) * r * (0.98 - 0.25 * life) + Math.sin(s * 5 + f.phase * 20) * 9 * life
        const fy = y + Math.sin(a) * r * 0.96 - life * r * 0.85 * f.tall
        const size = r * 0.17 * (1 - life)
        c.fillStyle = radial(
          c,
          [fx, fy, 0, size + 1],
          [
            [0, life < 0.35 ? look.young : look.old],
            [1, look.gone]
          ]
        )
        c.fillRect(fx - size, fy - size, size * 2, size * 2)
      }
      c.globalCompositeOperation = 'source-over'
      circle(c, x, y, r)
      c.fillStyle = look.face
      c.fill()
      c.lineWidth = r * 0.07
      c.strokeStyle = look.rim
      c.stroke()
      circle(c, x, y, r * 0.86)
      c.lineWidth = 2
      c.strokeStyle = look.line
      c.stroke()
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.font = `${r * 0.2}px 'Bebas Neue'`
      HOURS.forEach((hour, i) =>
        turned(x, y, (i * TAU) / 12, () => {
          c.fillStyle = look.hours
          c.fillText(hour, 0, -r * 0.71)
        })
      )
      const seconds = now.getSeconds()
      const minutes = now.getMinutes() + seconds / 60
      hand((((now.getHours() % 12) + minutes / 60) * TAU) / 12, 0.45, 0.045, look.hand)
      hand((minutes * TAU) / 60, 0.64, 0.03, look.hand)
      hand(((seconds - 1 + Math.min(1, part * 7)) * TAU) / 60, 0.76, 0.012, look.second)
      circle(c, x, y, r * 0.05)
      c.fillStyle = look.rim
      c.fill()
      c.globalCompositeOperation = glow
      // the tick strikes sparks from the rim
      const spark = part * 1.6
      const at = (seconds * TAU) / 60 - Math.PI / 2
      c.fillStyle = look.big
      if (spark < 1)
        for (let i = 0; i < 14; i++) {
          const a = at + (((i * 7) % 14) / 14 - 0.5) * 1.8
          const far = r * (1.02 + spark * (0.12 + ((i * 5) % 9) * 0.035))
          c.globalAlpha = 1 - spark
          circle(c, x + Math.cos(a) * far, y + Math.sin(a) * far + spark * spark * r * 0.12, 2.4)
          c.fill()
        }
      for (const p of embers) {
        const ey = wrap(p.y - s * p.speed, h)
        c.globalAlpha = (ey / h) * 0.9
        c.fillStyle = p.size > 2.2 ? look.big : look.small
        circle(
          c,
          p.x - eye.x * p.size * 12 + Math.sin(s * 1.4 + p.phase) * 20,
          ey,
          p.size * (0.4 + (ey / h) * 0.6)
        )
        c.fill()
      }
      c.globalAlpha = 1
      c.globalCompositeOperation = 'source-over'
    }
  },
  ms: 900,
  // the page burns from the bottom to the top
  change({ c, w, h, light }, k) {
    const top = h * 1.25 - k * h * 1.75
    const flame = (from: number, seed: number): void => {
      const steps = 24
      const at = (i: number): number =>
        from +
        (noise(i * 0.55, k * 8 + seed) - 0.5) * 300 +
        (noise(i * 1.7, k * 14 + seed) - 0.5) * 90
      c.beginPath()
      c.moveTo(0, h * 2)
      c.lineTo(0, at(0))
      for (let i = 0; i < steps; i++)
        c.quadraticCurveTo((i * w) / steps, at(i), ((i + 0.5) * w) / steps, (at(i) + at(i + 1)) / 2)
      c.lineTo(w, at(steps))
      c.lineTo(w, h * 2)
      c.fill()
    }
    const layers: [number, string][] = [
      [0, '#a5160a'],
      [70, '#ff6a14'],
      [140, '#ffc63a'],
      [190, light ? '#f4e8d4' : '#120606']
    ]
    for (const [below, colour] of layers) {
      c.fillStyle = colour
      flame(top + below, below)
    }
    if (k > 0.55) {
      c.globalCompositeOperation = 'destination-out'
      flame(top + h * 0.55, 3)
    }
  }
}
