import { circle, layer, linear, many, noise, radial, random, TAU } from './draw'
import type { SceneLook } from './types'

const DARK = {
  sky: ['#17202a', '#3a4856', '#1d262f'],
  moon: ['#f4f7f9', '#e4ebf0', '#c8d5e055', '#c8d5e000'],
  far: '#2b3743',
  near: '#18202a',
  window: '255,205,128',
  fog: '205,218,228',
  iron: '#0d1217',
  flame: '255,216,150',
  rain: '#dbe6ee',
  /** how much the lamps give to the air around them */
  lamps: 0.5
}
const LIGHT: typeof DARK = {
  sky: ['#cfd9e1', '#eef2f5', '#d5dee5'],
  moon: ['#ffffff', '#fffdf6', '#fff4d688', '#fff4d600'],
  far: '#b9c6d0',
  near: '#94a5b3',
  window: '255,226,160',
  fog: '255,255,255',
  iron: '#4d5c69',
  flame: '255,205,110',
  rain: '#5f7486',
  lamps: 0.42
}

/** The city in the fog: rain, windows and street lamps that flicker. */
export const silver: SceneLook = {
  make({ c, w, h, light, look: eye }) {
    const look = light ? LIGHT : DARK
    const sky = linear(
      c,
      [0, 0, 0, h],
      [
        [0, look.sky[0]],
        [0.6, look.sky[1]],
        [1, look.sky[2]]
      ]
    )
    const moon = radial(
      c,
      [w * 0.8, h * 0.17, 8, h * 0.42],
      [
        [0, look.moon[0]],
        [0.13, look.moon[1]],
        [0.16, look.moon[2]],
        [1, look.moon[3]]
      ]
    )
    const rain = many(170, () => [random(0, w * 1.2), random(0, h), random(0.35, 1)])
    const lamps = [0.36, 0.63, 0.9].map((x, i) => ({
      x: w * x,
      tall: h * [0.62, 0.74, 0.66][i],
      phase: random(0, 9)
    }))
    const row = (near: boolean): (() => void)[] => {
      const houses: (() => void)[] = []
      for (let left = -60; left < w + 40;) {
        const x = left
        const wide = random(56, 120)
        left += wide
        const top = h - h * (near ? random(0.36, 0.55) : random(0.52, 0.7))
        const pointed = Math.random() < 0.4
        const chimney = x + wide * 0.62
        houses.push(() => {
          c.fillStyle = near ? look.near : look.far
          c.fillRect(x, top, wide + 1, h - top + 30)
          c.beginPath()
          if (pointed) {
            c.moveTo(x - 4, top)
            c.lineTo(x + wide / 2, top - wide * 0.75)
            c.lineTo(x + wide + 4, top)
          } else c.rect(chimney, top - 22, 12, 24)
          c.fill()
        })
        if (!near) continue
        for (let i = 0; i < 8; i++) {
          if (Math.random() > 0.35) continue
          windows.push([
            x + wide * random(0.1, 0.8),
            top + (h - top) * random(0.16, 0.68) + 12,
            random(0, TAU)
          ])
        }
      }
      return houses
    }
    const windows: number[][] = []
    const [far, near] = [row(false), row(true)]
    const fog = (s: number, y: number, speed: number, thick: number): void => {
      const size = h * 0.36
      for (let i = 0; i < 7; i++) {
        const x = (((i * w) / 5 + s * speed) % (w * 1.4)) - w * 0.2
        c.save()
        c.translate(0, y + Math.sin(s * 0.3 + i) * 12)
        c.scale(1, 0.34)
        c.fillStyle = radial(
          c,
          [x, 0, 0, size],
          [
            [0, `rgba(${look.fog},${thick})`],
            [1, `rgba(${look.fog},0)`]
          ]
        )
        c.fillRect(x - size, -size, size * 2, size * 2)
        c.restore()
      }
    }
    const lamp = (s: number, x: number, tall: number, phase: number): void => {
      const y = h - tall
      const lit = 0.8 + 0.2 * noise(s * 5, phase) - (noise(s * 1.3, phase + 4) > 0.86 ? 0.45 : 0)
      c.fillStyle = look.iron
      c.fillRect(x - 3, y + 30, 6, tall)
      c.fillRect(x - 13, y + 28, 26, 4)
      c.beginPath()
      c.moveTo(x - 16, y - 3)
      c.lineTo(x, y - 20)
      c.lineTo(x + 16, y - 3)
      c.fill()
      c.fillStyle = `rgba(${look.flame},${lit})`
      c.beginPath()
      c.moveTo(x - 12, y - 2)
      c.lineTo(x + 12, y - 2)
      c.lineTo(x + 8, y + 28)
      c.lineTo(x - 8, y + 28)
      c.fill()
      c.fillStyle = radial(
        c,
        [x, y + 12, 0, 210],
        [
          [0, `rgba(${look.flame},${look.lamps * lit})`],
          [1, `rgba(${look.flame},0)`]
        ]
      )
      c.fillRect(x - 210, y - 198, 420, 420)
    }
    return (s) => {
      c.fillStyle = sky
      c.fillRect(0, 0, w, h)
      c.fillStyle = moon
      c.fillRect(0, 0, w, h)
      layer(c, eye, 6, () => {
        for (const house of far) house()
      })
      // the lamp of whoever looks for something in the fog, that follows the mouse
      const [hx, hy] = [w * (0.62 + eye.x * 0.36), h * (0.5 + eye.y * 0.4)]
      const seek = hx + Math.sin(s * 0.4) * 40
      c.fillStyle = linear(
        c,
        [w * 0.55, h * 1.1, seek, hy - h * 0.3],
        [
          [0, `rgba(${look.flame},.4)`],
          [1, `rgba(${look.flame},0)`]
        ]
      )
      c.beginPath()
      c.moveTo(w * 0.55 - 6, h * 1.1)
      c.lineTo(seek - h * 0.2, hy - h * 0.3)
      c.lineTo(seek + h * 0.2, hy - h * 0.3)
      c.lineTo(w * 0.55 + 6, h * 1.1)
      c.fill()
      c.translate(-eye.x * 16, -eye.y * 8)
      for (const house of near) house()
      for (const [x, y, phase] of windows) {
        c.fillStyle = `rgba(${look.window},${0.35 + 0.3 * Math.sin(s * 0.6 + phase)})`
        c.fillRect(x, y, 8, 13)
      }
      fog(s, h * 0.68, 16, 0.3)
      for (const { x, tall, phase } of lamps) {
        lamp(s, x, tall, phase)
        // its light on the wet street
        for (let i = 0; i < 9; i++) {
          const wide = 26 - i * 2 + Math.sin(s * 2.5 + i * 1.7) * 7
          c.fillStyle = `rgba(${look.flame},${0.34 - i * 0.034})`
          c.fillRect(x - wide / 2, h - 70 + i * 8, wide, 3)
        }
      }
      fog(s, h * 0.9, 34, 0.42)
      c.strokeStyle = look.rain
      c.lineWidth = 1
      for (const [rx, ry, z] of rain) {
        const y = ((ry + s * 760 * z) % (h + 40)) - 20
        const x = rx - y * 0.16
        c.globalAlpha = 0.4 * z
        c.beginPath()
        c.moveTo(x, y)
        c.lineTo(x - 3.4 * z, y + 21 * z)
        c.stroke()
      }
      c.globalAlpha = 1
    }
  },
  ms: 750,
  // a magnifying glass that comes nearer until the page is all inside it
  change({ c, w, h, light }, k) {
    const r = (Math.hypot(w, h) / 2) * k * k + 20
    const [x, y] = [w * (0.75 - 0.25 * k), h * (0.3 + 0.2 * k)]
    const [metal, shade] = light ? ['#8c9ba8', '#4d5c69'] : ['#d8e0e7', '#5d6d7b']
    c.fillStyle = light ? '#e4e9ed' : '#10161c'
    c.fillRect(0, 0, w, h)
    c.globalCompositeOperation = 'destination-out'
    circle(c, x, y, r)
    c.fill()
    c.globalCompositeOperation = 'source-over'
    c.lineWidth = 16
    c.strokeStyle = metal
    c.stroke()
    c.lineWidth = 3
    c.strokeStyle = shade
    c.stroke()
    c.translate(x, y)
    c.rotate(0.8)
    c.fillStyle = metal
    c.fillRect(r + 6, -13, 190, 26)
  }
}
