import { circle, layer, linear, many, noise, radial, random, TAU, wrap } from './draw'
import type { SceneLook } from './types'

const DARK = {
  sky: ['#04090d', '#0a1b22', '#14343a'],
  moon: ['#d9fff855', '#59cfc62e', '#0a1b2200'],
  ring: '#e8cf97',
  thin: '#7fe3dc',
  sea: ['#1c4a4f', '#071318'],
  crest: '127,227,220',
  gold: '232,207,151',
  rain: '#bdf5ee',
  bird: '#e8cf97'
}
const LIGHT: typeof DARK = {
  sky: ['#dcebea', '#eaf2ef', '#f7ecd6'],
  moon: ['#ffffffee', '#fff3d288', '#eaf2ef00'],
  ring: '#a37b2c',
  thin: '#157f7b',
  sea: ['#bfe0dc', '#e3efec'],
  crest: '13,107,104',
  gold: '163,123,44',
  rain: '#157f7b',
  bird: '#5b4a24'
}
const ROWS = 15
/** Seconds between a note and the next one: each one starts a ring, and lifts the waves. */
const BEAT = 3.6

/** The sea of Solaris-3: waves of sound under the tower of the logo, and a rain that rises. */
export const solaris: SceneLook = {
  make({ c, w, h, light, emblem, look: eye }) {
    const look = light ? LIGHT : DARK
    const [x, y, r] = [w * 0.8, h * 0.32, h * 0.2]
    const shore = h * 0.56
    const sky = linear(
      c,
      [0, 0, 0, shore],
      [
        [0, look.sky[0]],
        [0.6, look.sky[1]],
        [1, look.sky[2]]
      ]
    )
    const moon = radial(
      c,
      [x, y, 0, r * 3.4],
      [
        [0, look.moon[0]],
        [0.35, look.moon[1]],
        [1, look.moon[2]]
      ]
    )
    const sea = linear(
      c,
      [0, shore, 0, h],
      [
        [0, look.sea[0]],
        [1, look.sea[1]]
      ]
    )
    const bars = many(72, (i) => ({ at: (i / 72) * TAU, seed: random(0, 90) }))
    const rain = many(150, () => {
      const near = random(0.25, 1)
      return { x: random(0, w), y: random(0, h), near, speed: 70 + near * 260 }
    })
    const birds = many(7, () => ({
      x: random(0, 1),
      y: random(0.08, 0.34),
      size: random(5, 13),
      speed: random(0.008, 0.02),
      phase: random(0, TAU)
    }))
    return (s) => {
      c.fillStyle = sky
      c.fillRect(0, 0, w, h)
      c.fillStyle = moon
      c.fillRect(0, 0, w, h)
      const beat = (s % BEAT) / BEAT
      const hit = Math.exp(-beat * 5)

      layer(c, eye, 10, () => {
        // the notes go away from the tower
        c.strokeStyle = look.thin
        for (let i = 0; i < 4; i++) {
          const k = (beat + i) / 4
          c.globalAlpha = (1 - k) ** 2 * 0.55
          c.lineWidth = 2.4 - k * 1.6
          circle(c, x, y, r * (1.12 + k * 2.6))
          c.stroke()
        }
        // the dial around it is the sound itself
        c.lineCap = 'butt'
        for (const { at, seed } of bars) {
          const a = at + s * 0.03
          const loud = noise(seed, s * 1.6) ** 2 * (0.35 + hit * 0.75)
          const long = r * (0.05 + loud * 0.5)
          c.globalAlpha = 0.3 + loud * 0.7
          c.strokeStyle = loud > 0.28 ? look.ring : look.thin
          c.lineWidth = r * 0.032
          c.beginPath()
          c.moveTo(x + Math.cos(a) * r * 1.16, y + Math.sin(a) * r * 1.16)
          c.lineTo(x + Math.cos(a) * (r * 1.16 + long), y + Math.sin(a) * (r * 1.16 + long))
          c.stroke()
        }
        c.globalAlpha = 1
        if (emblem.complete && emblem.naturalWidth > 0) {
          const size = r * 1.9
          c.globalAlpha = light ? 0.92 : 0.86
          c.drawImage(emblem, x - size / 2, y - size / 2, size, size)
          c.globalAlpha = 1
        }
      })

      c.strokeStyle = look.bird
      c.lineWidth = 1.6
      layer(c, eye, 30, () => {
        for (const b of birds) {
          const bx = wrap(b.x + s * b.speed, 1.1) * w - 0.05 * w
          const by = b.y * h + Math.sin(s * 0.7 + b.phase) * 9
          const wing = b.size * (0.35 + 0.35 * Math.sin(s * 5 + b.phase))
          c.beginPath()
          c.moveTo(bx - b.size, by - wing)
          c.quadraticCurveTo(bx - b.size * 0.4, by - wing * 0.9, bx, by)
          c.quadraticCurveTo(bx + b.size * 0.4, by - wing * 0.9, bx + b.size, by - wing)
          c.stroke()
        }
      })

      // each row of the sea is a wave of sound, louder under the tower
      c.fillStyle = sea
      c.fillRect(0, shore, w, h - shore)
      for (let row = 0; row < ROWS; row++) {
        const deep = row / (ROWS - 1)
        const base = shore + (h - shore) * deep ** 1.45 * 1.02
        const tall = 7 + deep * 46
        const slide = -eye.x * (6 + deep * 34)
        const step = 9 + deep * 7
        // the note reaches the near rows later
        const lift = Math.exp(-Math.max(0, wrap(beat - deep * 0.35, 1)) * 6)
        c.beginPath()
        for (let px = -step; px <= w + step; px += step) {
          const at = (px - slide - x) / w
          const near = Math.exp(-at * at * 9)
          const slow = noise(px / (190 + deep * 150) + row * 7, s * 0.28 + row) - 0.5
          const fast = noise(px / (22 + deep * 20) + row * 3, s * 1.7) - 0.5
          c.lineTo(px, base - tall * (slow * 1.1 + fast * near * (0.5 + lift * 1.5)))
        }
        c.strokeStyle = `rgba(${row % 5 === 2 ? look.gold : look.crest},${0.25 + deep * 0.45})`
        c.lineWidth = 0.8 + deep * 1.3
        c.stroke()
        // what is behind a crest is hidden by it
        c.lineTo(w + step, h + 60)
        c.lineTo(-step, h + 60)
        c.globalAlpha = light ? 0.24 : 0.36
        c.fillStyle = look.sea[1]
        c.fill()
        c.globalAlpha = 1
      }

      // the Lament: it rains upwards
      c.strokeStyle = look.rain
      for (const p of rain) {
        const py = wrap(p.y - s * p.speed, h * 1.1) - h * 0.05
        const px = p.x - eye.x * p.near * 34
        c.globalAlpha = p.near * (light ? 0.32 : 0.4)
        c.lineWidth = 0.5 + p.near
        c.beginPath()
        c.moveTo(px, py)
        c.lineTo(px, py + 8 + p.near * 26)
        c.stroke()
      }
      c.globalAlpha = 1
    }
  },
  ms: 800,
  // a note strikes the page, and its rings carry it away
  change({ c, w, h, light }, k) {
    const [x, y] = [w * 0.5, h * 0.5]
    const far = Math.hypot(w, h) / 2
    const from = far * Math.max(0, (k - 0.35) / 0.65) ** 1.4 * 1.05
    const to = far * Math.min(1, k / 0.5) ** 0.7 * 1.05
    if (to > from) {
      circle(c, x, y, to)
      c.arc(x, y, from, 0, TAU, true)
      c.fillStyle = light ? '#eaf2ef' : '#061217'
      c.fill('evenodd')
    }
    const colours = light ? ['#a37b2c', '#157f7b'] : ['#e8cf97', '#7fe3dc']
    for (let i = 0; i < 6; i++) {
      const q = Math.max(0, Math.min(1, k * 1.5 - i * 0.09))
      if (q <= 0 || q >= 1) continue
      c.globalAlpha = 1 - q
      c.strokeStyle = colours[i % 2]
      c.lineWidth = 10 * (1 - q) + 1
      circle(c, x, y, far * q)
      c.stroke()
    }
    c.globalAlpha = 1
  }
}
