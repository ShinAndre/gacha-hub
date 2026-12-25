import { circle, layer, many, radial, random, TAU, wrap } from './draw'
import type { SceneLook } from './types'

const DARK = {
  sky: '#0b0a1f',
  nebula: ['#4a35a0aa', '#2a1f6a66', '#0b0a1f00'],
  near: '#ffeec4',
  far: '#c9bcff',
  planet: ['#e7d3ff', '#7a5fd0', '#1c1550'],
  ring: '234,211,160',
  moon: '#fff3cf',
  rail: '#ead3a088',
  sleeper: '#ead3a044',
  engine: '#ead3a0',
  coach: '#2c2358',
  lamp: '#fff0b8',
  glow: '#ffd98a'
}
const LIGHT: typeof DARK = {
  sky: '#f1edfa',
  nebula: ['#ffd9b0cc', '#d9c8ff99', '#f1edfa00'],
  near: '#c0903a',
  far: '#8f7fd8',
  planet: ['#ffffff', '#c3aef2', '#8a72cf'],
  ring: '176,132,52',
  moon: '#a87820',
  rail: '#8a6a2caa',
  sleeper: '#8a6a2c55',
  engine: '#a87820',
  coach: '#4a3d8a',
  lamp: '#fff3c4',
  glow: '#ffc65a'
}

/** The rails among the stars, with the Express that runs on them. */
export const express: SceneLook = {
  make({ c, w, h, light, look: eye }) {
    const look = light ? LIGHT : DARK
    const stars = many(260, () => ({
      x: random(0, w),
      y: random(0, h),
      z: random(0.15, 1),
      phase: random(0, TAU)
    }))
    const nebula = radial(
      c,
      [w * 0.78, h * 0.2, 0, w * 0.6],
      [
        [0, look.nebula[0]],
        [0.45, look.nebula[1]],
        [1, look.nebula[2]]
      ]
    )
    const moons = [
      [w * 0.47, h * 0.13, h * 0.022],
      [w * 0.6, h * 0.34, h * 0.011]
    ]
    const [px, py, r] = [w * 0.86, h * 0.27, h * 0.15]
    const planet = c.createRadialGradient(px - r * 0.4, py - r * 0.5, r * 0.1, px, py, r)
    look.planet.forEach((colour, i) => planet.addColorStop(i / 2, colour))
    const rail = (u: number): [number, number] => [
      w * (-0.05 + 1.15 * u),
      h * (1.02 - 0.62 * u ** 1.7) + Math.sin(u * 5) * 22
    ]
    /** One half of the rings, with the moons on it. */
    const ring = (s: number, from: number, to: number): void => {
      c.save()
      c.translate(px, py)
      c.rotate(-0.35)
      c.scale(1, 0.26)
      for (let i = 0; i < 4; i++) {
        c.beginPath()
        c.arc(0, 0, r * (1.45 + i * 0.13), from, to)
        c.strokeStyle = `rgba(${look.ring},${0.65 - i * 0.13})`
        c.lineWidth = 5 - i
        c.stroke()
      }
      c.fillStyle = look.moon
      for (let i = 0; i < 9; i++) {
        const q = (s * 0.25 + (i * TAU) / 9) % TAU
        if (q < from || q > to) continue
        circle(c, Math.cos(q) * r * 1.6, Math.sin(q) * r * 1.6, 4)
        c.fill()
      }
      c.restore()
    }
    return (s) => {
      c.fillStyle = look.sky
      c.fillRect(0, 0, w, h)
      c.fillStyle = nebula
      c.fillRect(0, 0, w, h)
      // far away, two more worlds
      layer(c, eye, 10, () => {
        for (const [x, y, size] of moons) {
          c.fillStyle = look.planet[1]
          circle(c, x, y, size)
          c.fill()
          c.fillStyle = look.sky
          c.globalAlpha = 0.6
          circle(c, x + size * 0.45, y + size * 0.3, size * 0.95)
          c.fill()
          c.globalAlpha = 1
        }
      })
      for (const p of stars) {
        const x = wrap(p.x - s * 46 * p.z, w)
        c.globalAlpha = 0.35 + 0.6 * p.z * Math.abs(Math.sin(s * 1.2 + p.phase))
        c.fillStyle = p.z > 0.8 ? look.near : look.far
        c.fillRect(
          x - eye.x * 30 * p.z,
          p.y + Math.sin((x / w) * 3) * 18 * p.z - eye.y * 18 * p.z,
          14 * p.z * p.z + 1,
          p.z * 2
        )
      }
      c.globalAlpha = 1
      // a comet, every seven seconds
      const fall = (s % 7) / 1.3
      if (fall < 1) {
        const n = Math.floor(s / 7)
        const [x, y] = [w * (0.95 - ((n * 0.37) % 0.5) - fall * 0.35), h * (0.05 + fall * 0.42)]
        const tail = c.createLinearGradient(x, y, x + w * 0.13, y - h * 0.15)
        tail.addColorStop(0, look.near)
        tail.addColorStop(1, look.nebula[2])
        c.strokeStyle = tail
        c.lineWidth = 2.5
        c.globalAlpha = Math.sin(fall * Math.PI)
        c.beginPath()
        c.moveTo(x, y)
        c.lineTo(x + w * 0.13, y - h * 0.15)
        c.stroke()
        c.globalAlpha = 1
      }
      layer(c, eye, 22, () => {
        ring(s, Math.PI, TAU)
        c.fillStyle = planet
        circle(c, px, py, r)
        c.fill()
        // bands of clouds that turn with it
        c.save()
        c.clip()
        c.translate(px, py)
        c.rotate(-0.35)
        c.fillStyle = look.planet[0]
        for (let i = 0; i < 6; i++) {
          c.globalAlpha = 0.1 + 0.05 * (i % 3)
          c.beginPath()
          c.ellipse(
            Math.sin(s * 0.2 + i * 2) * r * 0.5,
            r * (-0.7 + i * 0.28),
            r * (0.9 - 0.1 * (i % 3)),
            r * 0.045,
            0,
            0,
            TAU
          )
          c.fill()
        }
        c.restore()
        ring(s, 0, Math.PI)
      })
      c.translate(-eye.x * 40, -eye.y * 20)
      c.strokeStyle = look.rail
      c.lineWidth = 1.6
      for (const gap of [0, 15]) {
        c.beginPath()
        for (let i = 0; i <= 60; i++) {
          const [x, y] = rail(i / 60)
          c.lineTo(x, y + gap * (1 - i / 75))
        }
        c.stroke()
      }
      c.strokeStyle = look.sleeper
      c.beginPath()
      for (let i = 0; i < 70; i++) {
        const [x, y] = rail((i / 70 + s * 0.012) % 1)
        c.moveTo(x, y - 3)
        c.lineTo(x + 4, y + 17)
      }
      c.stroke()
      const head = (s * 0.085 + 0.3) % 1.35
      for (let i = 0; i < 16; i++) {
        const u = head - i * 0.0155
        if (u < 0 || u > 1) continue
        const [[x, y], [x2, y2]] = [rail(u), rail(u + 0.008)]
        const k = 1 - u * 0.45
        c.save()
        c.translate(x, y)
        c.rotate(Math.atan2(y2 - y, x2 - x))
        c.fillStyle = i ? look.coach : look.engine
        c.fillRect(-9 * k, -19 * k, 19 * k, 18 * k)
        c.fillStyle = look.lamp
        c.shadowColor = look.glow
        c.shadowBlur = 14
        c.fillRect(-6 * k, -14 * k, 5 * k, 5 * k)
        c.fillRect(2 * k, -14 * k, 5 * k, 5 * k)
        c.restore()
      }
    }
  },
  ms: 550,
  // the jump: every star becomes a streak
  change({ c, w, h, light }, k) {
    if (!light) c.globalCompositeOperation = 'lighter'
    const a = Math.sin(k * Math.PI)
    const [soft, gold] = light ? ['110,90,200', '176,132,52'] : ['190,170,255', '255,232,180']
    c.lineWidth = 2
    for (let i = 0; i < 150; i++) {
      const [x, y] = [Math.cos(i * 2.399), Math.sin(i * 2.399)]
      const near = w * 0.75 * ((((i * 37) % 100) / 100 + k) % 1) ** 2
      const far = near + 190 * a * (0.2 + near / w)
      c.strokeStyle = `rgba(${i % 3 ? soft : gold},${a})`
      c.beginPath()
      c.moveTo(w / 2 + x * near, h / 2 + y * near)
      c.lineTo(w / 2 + x * far, h / 2 + y * far)
      c.stroke()
    }
  }
}
