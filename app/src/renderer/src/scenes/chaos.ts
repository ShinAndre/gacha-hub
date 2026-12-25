import { circle, many, noise, radial, random, TAU } from './draw'
import type { SceneLook } from './types'

const DARK = {
  space: '#0b0613',
  halo: ['#8b1f86aa', '#3a146a88', '#0b061300'],
  line: '255,77,157',
  other: '#46e0ff77',
  hole: ['#000000', '#050208', '#05020800'],
  eye: '#ff4d9d',
  pupil: '#0b0613',
  shard: '#1a0a2b',
  edge: '#ff76b499'
}
const LIGHT: typeof DARK = {
  space: '#f8eef6',
  halo: ['#ff9ccbaa', '#d9b8ff77', '#f8eef600'],
  line: '214,20,110',
  other: '#0092b8aa',
  hole: ['#ffffff', '#fff7fc', '#fff7fc00'],
  eye: '#ec2f86',
  pupil: '#2a0a24',
  shard: '#ffffff',
  edge: '#d6146e99'
}

/** The vortex, and the eye that looks out of it. */
export const chaos: SceneLook = {
  make({ c, w, h, light, look: mouse }) {
    const look = light ? LIGHT : DARK
    const [x, y, r] = [w * 0.83, h * 0.19, h * 0.17]
    const halo = radial(
      c,
      [x, y, r * 0.6, w * 0.55],
      [
        [0, look.halo[0]],
        [0.35, look.halo[1]],
        [1, look.halo[2]]
      ]
    )
    const hole = radial(
      c,
      [x, y, 0, r * 0.95],
      [
        [0, look.hole[0]],
        [0.8, look.hole[1]],
        [1, look.hole[2]]
      ]
    )
    const shards = many(26, () => ({
      at: random(0, TAU),
      far: random(0.55, 1.5),
      size: random(8, 42),
      speed: random(0.05, 0.16),
      turn: random(0, TAU),
      corners: many(4, () => random(0.5, 1))
    }))
    const motes = many(120, () => [random(0, TAU), random(0, 1), random(0.05, 0.14)])
    return (s) => {
      c.fillStyle = look.space
      c.fillRect(0, 0, w, h)
      c.fillStyle = halo
      c.fillRect(0, 0, w, h)
      c.globalCompositeOperation = light ? 'multiply' : 'lighter'
      for (let k = 0; k < 17; k++) {
        const wide = r * (1 + k * 0.115)
        c.beginPath()
        for (let i = 0; i <= 90; i++) {
          const a = (i / 90) * TAU
          const n = noise(Math.cos(a) * 1.7 + 5, Math.sin(a) * 1.7 + 5 + k * 0.13, s * 0.45) - 0.5
          const q = wide * (1 + n * (0.55 + k * 0.05))
          const turned = a + s * 0.12 * (1 + k * 0.03)
          c.lineTo(x + Math.cos(turned) * q * 1.12, y + Math.sin(turned) * q * 0.92)
        }
        c.strokeStyle = k % 5 === 2 ? look.other : `rgba(${look.line},${0.75 - k * 0.042})`
        c.lineWidth = k ? 1.2 : 3
        c.stroke()
      }
      // what is around falls into it
      c.fillStyle = `rgb(${look.line})`
      for (const [at, phase, speed] of motes) {
        const life = (phase + s * speed) % 1
        const far = r * (0.9 + 3.2 * (1 - life) ** 1.5)
        const a = at + life * 3.2
        c.globalAlpha = Math.sin(life * Math.PI)
        circle(c, x + Math.cos(a) * far * 1.3, y + Math.sin(a) * far, 1 + 1.6 * life)
        c.fill()
      }
      c.globalAlpha = 1
      c.globalCompositeOperation = 'source-over'
      c.fillStyle = hole
      circle(c, x, y, r * 0.95)
      c.fill()
      // the eye looks at the mouse, and blinks
      const blink = s % 5.3
      const open = blink < 0.3 ? Math.max(0.04, Math.abs(blink / 0.15 - 1)) : 1
      const [ex, ey] = [
        x + (mouse.x * 0.3 + (noise(s * 0.6, 3) - 0.5) * 0.12) * r,
        y + mouse.y * 0.09 * r
      ]
      c.save()
      c.beginPath()
      c.ellipse(x, y, r * 0.56, r * 0.27 * open, 0, 0, TAU)
      c.fillStyle = look.eye
      c.shadowColor = look.eye
      c.shadowBlur = 40
      c.fill()
      c.shadowBlur = 0
      c.clip()
      // the iris, thread by thread
      c.strokeStyle = look.pupil
      c.lineWidth = 1
      c.globalAlpha = 0.45
      c.beginPath()
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * TAU + s * 0.1
        c.moveTo(ex + Math.cos(a) * r * 0.09, ey + Math.sin(a) * r * 0.09)
        c.lineTo(ex + Math.cos(a) * r * 0.23, ey + Math.sin(a) * r * 0.23)
      }
      c.stroke()
      circle(c, ex, ey, r * 0.24)
      c.lineWidth = 3
      c.stroke()
      c.globalAlpha = 1
      c.fillStyle = look.pupil
      c.beginPath()
      c.ellipse(ex, ey, r * 0.055, r * 0.2, 0, 0, TAU)
      c.fill()
      c.restore()
      c.fillStyle = look.shard
      c.strokeStyle = look.edge
      c.lineWidth = 1.2
      c.translate(-mouse.x * 26, -mouse.y * 16)
      for (const p of shards) {
        const a = p.at + s * p.speed
        const far = r * 1.4 * p.far * (1 + 0.06 * Math.sin(s + p.turn))
        c.save()
        c.translate(x + Math.cos(a) * far * 1.7, y + Math.sin(a) * far)
        c.rotate(p.turn + s * p.speed * 3)
        c.beginPath()
        p.corners.forEach((n, i) => {
          const size = p.size * n * (i % 2 ? 0.45 : 1)
          c.lineTo(Math.cos((i * TAU) / 4) * size, Math.sin((i * TAU) / 4) * size)
        })
        c.closePath()
        c.fill()
        c.stroke()
        c.restore()
      }
      c.translate(mouse.x * 26, mouse.y * 16)
      // now and then the picture slips
      if (s % 4.2 < 0.22)
        for (let i = 0; i < 7; i++) {
          const [from, tall] = [random(0, h - 26), random(4, 26)]
          c.drawImage(c.canvas, 0, from, w, tall, random(-50, 50), from, w, tall)
        }
    }
  },
  ms: 550,
  // the signal breaks into slices
  change({ c, w, h, light }, k) {
    const space = light ? '#f8eef6' : '#0b0613'
    const colours = light ? ['#ec2f86', '#19b4dc'] : ['#ff4d9d', '#46e0ff']
    c.globalAlpha = (1 - k) * 0.95
    for (let i = 0; i < 26; i++) {
      c.fillStyle = [...colours, space, space][i % 4]
      c.fillRect(
        random(-w * 0.3, w * 0.5),
        random(0, h),
        random(w * 0.3, w),
        random(4, 46) * (1 - k)
      )
    }
  }
}
