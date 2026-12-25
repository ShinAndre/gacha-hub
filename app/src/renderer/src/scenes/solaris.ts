import { circle, layer, linear, many, noise, radial, random, TAU, wrap } from './draw'
import type { SceneLook } from './types'

const DARK = {
  sky: ['#02060c', '#0a2430', '#1d5a5c', '#c9a15e'],
  moon: ['#f4fffbcc', '#8ff0e66b', '#2c8a8a2e', '#0a243000'],
  aurora: ['#5ff0dc', '#4aa3e8', '#e8cf97'],
  star: '#d9fff8',
  far: '#154048',
  near: '#0a2229',
  window: '#ffd98a',
  mist: ['#5fc9c200', '#5fc9c255', '#5fc9c200'],
  ring: '#ffe0a0',
  thin: '#7fe3dc',
  sea: ['#2f7d7e', '#0b2b33', '#030b10'],
  deep: '#041016',
  crest: '127,227,220',
  gold: '255,217,138',
  ribbon: ['255,217,138', '127,227,220', '94,160,240'],
  rain: '#c8fff8',
  bird: '#ffe0a0',
  shard: '#0d2c35'
}
const LIGHT: typeof DARK = {
  sky: ['#b9dde2', '#d8ecea', '#f6efdc', '#ffd58c'],
  moon: ['#6fbab6', '#93cdc8e6', '#ffe3a688', '#eaf2ef00'],
  aurora: ['#3cbfb4', '#6db1e6', '#eeb24f'],
  star: '#ffffff',
  far: '#a5cccd',
  near: '#7fb1b4',
  window: '#fff3c9',
  mist: ['#ffffff00', '#ffffffcc', '#ffffff00'],
  ring: '#a8781f',
  thin: '#157f7b',
  sea: ['#8fcfcb', '#c3e2de', '#e6f1ee'],
  deep: '#dcecea',
  crest: '13,107,104',
  gold: '176,122,26',
  ribbon: ['190,130,24', '16,128,122', '40,110,180'],
  rain: '#157f7b',
  bird: '#5b4a24',
  shard: '#f6fffd'
}
const ROWS = 13
/** Seconds between a note and the next one: each one starts a ring, and lifts the waves. */
const BEAT = 3.6

/** Broken towers along the horizon, as points of one outline from the left edge to the right one. */
function ruins(
  w: number,
  tall: number,
  wide: number
): { line: [number, number][]; lit: number[][] } {
  const line: [number, number][] = [[-80, 0]]
  const lit: number[][] = []
  for (let x = -80; x < w + 80;) {
    const [across, up] = [random(0.35, 1.2) * wide, random(0.15, 1) ** 2 * tall]
    const lean = random(-0.12, 0.12) * across
    line.push([x, -up * 0.9], [x + across * 0.3 + lean, -up])
    // some end in a spire, some are cut off
    if (random(0, 1) < 0.5) line.push([x + across * 0.5, -up * 1.6])
    else line.push([x + across * 0.55, -up * random(0.7, 0.95)])
    line.push([x + across, -up * random(0.6, 0.9)], [x + across, -random(0, 0.12) * tall])
    if (up > tall * 0.35)
      lit.push(
        ...many(3, () => [x + random(0.25, 0.75) * across, -up * random(0.2, 0.75), random(0, 9)])
      )
    x += across * random(1, 1.7)
    line.push([x, -random(0, 0.1) * tall])
  }
  line.push([w + 160, 0])
  return { line, lit }
}

/** The sea of Solaris-3: waves of sound under the tower of the logo, and a rain that rises. */
export const solaris: SceneLook = {
  make({ c, w, h, light, emblem, look: eye }) {
    const look = light ? LIGHT : DARK
    const [x, y, r] = [w * 0.8, h * 0.32, h * 0.2]
    const shore = h * 0.6
    const glow = light ? 'multiply' : 'lighter'
    const sky = linear(
      c,
      [0, 0, 0, shore],
      [
        [0, look.sky[0]],
        [0.45, look.sky[1]],
        [0.86, look.sky[2]],
        [1, look.sky[3]]
      ]
    )
    const moon = radial(
      c,
      [x, y, 0, r * 4.4],
      [
        [0, look.moon[0]],
        [0.2, look.moon[1]],
        [0.5, look.moon[2]],
        [1, look.moon[3]]
      ]
    )
    const sea = linear(
      c,
      [0, shore, 0, h],
      [
        [0, look.sea[0]],
        [0.35, look.sea[1]],
        [1, look.sea[2]]
      ]
    )
    const mist = linear(
      c,
      [0, shore - h * 0.12, 0, shore + h * 0.05],
      [
        [0, look.mist[0]],
        [0.7, look.mist[1]],
        [1, look.mist[2]]
      ]
    )
    // one high: every column of a curtain stretches it
    const curtains = look.aurora.map((colour) =>
      linear(
        c,
        [0, 0, 0, 1],
        [
          [0, `${colour}00`],
          [0.62, `${colour}${light ? '66' : '5c'}`],
          [0.8, `${colour}${light ? '3a' : '33'}`],
          [1, `${colour}00`]
        ]
      )
    )
    const back = ruins(w, h * 0.19, h * 0.055)
    const front = ruins(w, h * 0.13, h * 0.09)
    const bars = many(96, (i) => ({ at: (i / 96) * TAU, seed: random(0, 90) }))
    const stars = many(90, () => [
      random(0, w),
      random(0, shore * 0.8),
      random(0.4, 1.5),
      random(0, 9)
    ])
    const glints = many(46, () => [random(-1, 1), random(0, 1), random(0, 9)])
    const rain = many(130, () => {
      const near = random(0.25, 1)
      return { x: random(0, w), y: random(0, h), near, speed: 70 + near * 260 }
    })
    const drops = many(16, () => ({ x: random(0, 1), y: random(0.1, 1), phase: random(0, 1) }))
    const birds = many(9, () => ({
      x: random(0, 1),
      y: random(0.08, 0.36),
      size: random(6, 16),
      speed: random(0.008, 0.02),
      phase: random(0, TAU)
    }))
    const shards = many(20, () => ({
      x: random(0, 1),
      y: random(0, 1),
      size: random(6, 30),
      speed: random(0.006, 0.02),
      turn: random(0, TAU),
      thin: random(0.28, 0.5)
    }))
    const city = ({ line, lit }: ReturnType<typeof ruins>, fill: string, s: number): void => {
      c.beginPath()
      for (const [px, py] of line) c.lineTo(px, shore + py + 2)
      c.closePath()
      c.fillStyle = fill
      c.fill()
      c.fillStyle = look.window
      for (const [px, py, seed] of lit) {
        c.globalAlpha = 0.25 + 0.75 * noise(seed, s * 0.5)
        c.fillRect(px, shore + py, 2, 4)
      }
      c.globalAlpha = 1
    }
    return (s) => {
      c.fillStyle = sky
      c.fillRect(0, 0, w, h)
      const beat = (s % BEAT) / BEAT
      const hit = Math.exp(-beat * 5)

      c.fillStyle = look.star
      for (const [px, py, size, seed] of stars) {
        c.globalAlpha = noise(seed * 9, s * 0.7) ** 2
        c.fillRect(px - eye.x * 3, py - eye.y * 2, size, size)
      }
      c.globalAlpha = 1

      // curtains of light, folded by the same sound
      c.globalCompositeOperation = glow
      layer(c, eye, 6, () => {
        const step = 20
        curtains.forEach((fill, i) => {
          c.fillStyle = fill
          for (let px = -20; px < w + 20; px += step) {
            const fold = noise(px / 260 + i * 9, s * 0.09 + i)
            const thread = noise(px / 34 + i * 5, s * 0.22)
            c.globalAlpha = Math.min(1, fold * 1.5) * (0.35 + 0.65 * thread)
            c.save()
            c.translate(px, h * (i * 0.05 - 0.1 + 0.2 * noise(px / 330 + i * 4, s * 0.07)))
            c.scale(1, h * (0.3 + 0.36 * fold))
            c.fillRect(0, 0, step, 1)
            c.restore()
          }
        })
        c.globalAlpha = 1
      })
      c.globalCompositeOperation = 'source-over'
      c.fillStyle = moon
      c.globalAlpha = 0.8 + hit * 0.2
      c.fillRect(0, 0, w, h)
      c.globalAlpha = 1

      layer(c, eye, 5, () => city(back, look.far, s))
      layer(c, eye, 10, () => {
        // the notes go away from the tower
        c.strokeStyle = look.thin
        for (let i = 0; i < 5; i++) {
          const k = (beat + i) / 5
          c.globalAlpha = (1 - k) ** 1.6 * 0.75
          c.lineWidth = 4 - k * 3
          circle(c, x, y, r * (1.12 + k * 4))
          c.stroke()
        }
        // the dial around it is the sound itself
        c.lineCap = 'butt'
        for (const { at, seed } of bars) {
          const a = at + s * 0.03
          const loud = noise(seed, s * 1.6) ** 2 * (0.4 + hit)
          const long = r * (0.05 + loud * 0.55)
          c.globalAlpha = 0.45 + Math.min(0.55, loud)
          c.strokeStyle = loud > 0.28 ? look.ring : look.thin
          c.lineWidth = r * 0.028
          c.beginPath()
          c.moveTo(x + Math.cos(a) * r * 1.16, y + Math.sin(a) * r * 1.16)
          c.lineTo(x + Math.cos(a) * (r * 1.16 + long), y + Math.sin(a) * (r * 1.16 + long))
          c.stroke()
        }
        // two hands of light run around it, one against the other
        c.strokeStyle = look.ring
        c.lineWidth = r * 0.018
        for (const [far, speed] of [
          [1.08, 0.35],
          [1.86, -0.22]
        ])
          for (let i = 0; i < 12; i++) {
            const a = s * speed - Math.sign(speed) * i * 0.09
            c.globalAlpha = (1 - i / 12) * 0.9
            c.beginPath()
            c.arc(x, y, r * far, a, a + 0.1)
            c.stroke()
          }
        c.globalAlpha = 1
        if (emblem.complete && emblem.naturalWidth > 0) {
          const size = r * 1.9
          c.drawImage(emblem, x - size / 2, y - size / 2, size, size)
        }
      })
      layer(c, eye, 16, () => city(front, look.near, s))
      c.fillStyle = mist
      c.fillRect(0, shore - h * 0.12, w, h * 0.17)

      c.strokeStyle = look.bird
      c.lineWidth = 1.8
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
      // the light of the tower on the water
      c.fillStyle = `rgb(${look.gold})`
      for (const [side, down, seed] of glints) {
        const gy = shore + (h - shore) * down ** 1.3
        const wide = (0.25 + down) * r * 0.9 * noise(seed, s * 1.4)
        c.globalAlpha = (1 - down * 0.7) * (0.25 + hit * 0.35)
        c.fillRect(
          x - eye.x * 10 + side * r * (0.15 + down * 0.7) - wide / 2,
          gy,
          wide,
          1 + down * 2.4
        )
      }
      c.globalAlpha = 1
      for (let row = 0; row < ROWS; row++) {
        const deep = row / (ROWS - 1)
        const base = shore + (h - shore) * deep ** 1.45 * 1.02 + 6
        const tall = 6 + deep * 58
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
          c.lineTo(px, base - tall * (slow * 1.2 + fast * near * (0.5 + lift * 1.5)))
        }
        const gold = row % 4 === 2
        c.strokeStyle = `rgba(${gold ? look.gold : look.crest},${0.35 + deep * 0.5})`
        c.lineWidth = 0.8 + deep * 1.6
        c.stroke()
        // the crest that a note reaches lights up
        c.globalAlpha = lift * 0.4
        c.lineWidth = 5 + deep * 9
        c.stroke()
        // what is behind a crest is hidden by it
        c.lineTo(w + step, h + 60)
        c.lineTo(-step, h + 60)
        c.globalAlpha = light ? 0.2 : 0.26
        c.fillStyle = look.deep
        c.fill()
        c.globalAlpha = 1
      }

      // where the drops leave the water
      c.strokeStyle = look.rain
      c.lineWidth = 1.2
      for (const d of drops) {
        const k = wrap(d.phase + s * 0.35, 1)
        const wide = (8 + 46 * d.y) * k
        c.globalAlpha = (1 - k) * 0.6
        c.beginPath()
        c.ellipse(d.x * w, shore + (h - shore) * d.y, wide, wide * 0.26, 0, 0, TAU)
        c.stroke()
      }
      c.globalAlpha = 1

      // the voice of the Rover: a ribbon of sound across the page
      c.globalCompositeOperation = glow
      layer(c, eye, 22, () => {
        for (let strand = 0; strand < 18; strand++) {
          const k = strand / 17
          c.beginPath()
          for (let px = -60; px <= w + 60; px += 20) {
            const at = px / w
            const swell =
              (0.3 + 0.7 * Math.sin(at * Math.PI)) *
              (0.5 + noise(at * 2.4 - s * 0.22, 7) + hit * 0.25)
            const turn = at * 9 - s * 0.9 + k * 2.1
            c.lineTo(
              px,
              h * (0.62 - at * 0.2) +
                Math.sin(turn) * h * 0.085 * swell * Math.cos(k * 3 + at * 5 + s * 0.3)
            )
          }
          c.strokeStyle = `rgba(${look.ribbon[strand % 6 === 0 ? 0 : strand % 6 === 3 ? 2 : 1]},${strand % 6 === 0 ? 0.6 : 0.26})`
          c.lineWidth = strand % 6 === 0 ? 1.7 : 1
          c.stroke()
        }
      })
      c.globalCompositeOperation = 'source-over'

      // broken crystals hang in the air, and go up with the rain
      layer(c, eye, 44, () => {
        for (const p of shards) {
          const px = p.x * w + Math.sin(s * 0.3 + p.turn) * 14
          const py = wrap(p.y - s * p.speed, 1.2) * h - 0.1 * h
          c.save()
          c.translate(px, py)
          c.rotate(p.turn + Math.sin(s * 0.25 + p.turn) * 0.5)
          const [long, thin] = [p.size, p.size * p.thin]
          c.beginPath()
          c.moveTo(0, -long)
          c.lineTo(thin, -long * 0.2)
          c.lineTo(thin * 0.4, long)
          c.lineTo(-thin, long * 0.15)
          c.closePath()
          c.globalAlpha = 0.85
          c.fillStyle = look.shard
          c.fill()
          c.strokeStyle = p.size > 18 ? look.ring : look.thin
          c.lineWidth = 1.2
          c.stroke()
          // its lit side
          c.beginPath()
          c.moveTo(0, -long)
          c.lineTo(thin, -long * 0.2)
          c.lineTo(thin * 0.4, long)
          c.closePath()
          c.globalAlpha = 0.2 + 0.35 * noise(p.turn, s * 0.8)
          c.fillStyle = c.strokeStyle
          c.fill()
          c.restore()
        }
      })

      // the Lament: it rains upwards
      c.strokeStyle = look.rain
      for (const p of rain) {
        const py = wrap(p.y - s * p.speed, h * 1.1) - h * 0.05
        const px = p.x - eye.x * p.near * 34
        c.globalAlpha = p.near * (light ? 0.35 : 0.5)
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
