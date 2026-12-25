import { circle, linear, wrap } from './draw'
import type { SceneLook } from './types'

const STEP = 26
/** height on the screen, height of the strip, speed */
const STRIPS = [
  [-0.3, 64, 90],
  [0.16, 46, -130],
  [0.4, 30, 170]
]

/** Dots of a printed page, strips of tape that run and the lines of an old television. */
export const eridu: SceneLook = {
  make({ c, w, h, light }) {
    const [paper, dot] = light ? ['#f3f2ec', '#dcdad0'] : ['#111111', '#2b2b2b']
    const strips = light ? ['#f7e01e', '#ff5b1f', '#0a0a0a'] : ['#f7e01e', '#ff5b1f', '#f4f4f4']
    return (s) => {
      c.fillStyle = paper
      c.fillRect(0, 0, w, h)
      for (let y = 0; y < h + STEP; y += STEP)
        for (let x = 0; x < w + STEP; x += STEP) {
          const k = 0.5 + 0.5 * Math.sin(x * 0.008 + y * 0.011 - s * 1.6)
          const r = k * k * (4 + (8 * x) / w)
          if (r < 0.6) continue
          c.fillStyle = k > 0.93 ? '#f7e01e' : dot
          circle(c, x + ((y / STEP) % 2) * 13, y, r)
          c.fill()
        }
      c.save()
      c.translate(w * 0.62, h * 0.5)
      c.rotate(-0.17)
      c.textBaseline = 'middle'
      STRIPS.forEach(([at, tall, speed], i) => {
        const y = at * h
        c.fillStyle = strips[i]
        c.fillRect(-w, y - tall / 2, w * 2, tall)
        c.fillStyle = light && i === 2 ? '#f4f4f4' : '#0a0a0a'
        c.font = `italic 800 ${tall * 0.74}px Kanit`
        const words = 'GACHA HUB  ///  '
        const long = c.measureText(words).width
        for (let x = -w + wrap(s * speed, long) - long; x < w; x += long)
          c.fillText(words, x, y + tall * 0.04)
      })
      c.restore()
      c.fillStyle = light ? '#00000009' : '#00000033'
      for (let y = (s * 30) % 4; y < h; y += 4) c.fillRect(0, y, w, 1.6)
      const beam = (((s * 0.13) % 1.4) - 0.2) * h
      c.fillStyle = linear(
        c,
        [0, beam - 60, 0, beam + 60],
        [
          [0, '#ffffff00'],
          [0.5, light ? '#ffffff88' : '#ffffff1c'],
          [1, '#ffffff00']
        ]
      )
      c.fillRect(0, beam - 60, w, 120)
    }
  },
  ms: 550,
  // the channel changes: static, then the picture opens from the middle
  change({ c, w, h, light }, k) {
    if (k < 0.55) {
      for (let y = 0; y < h; y += 8)
        for (let x = 0; x < w; x += 24) {
          const v = (Math.random() * 255) | 0
          c.fillStyle = `rgba(${v},${v},${v},.9)`
          c.fillRect(x, y, 24, 8)
        }
      return
    }
    const open = (h / 2) * ((k - 0.55) / 0.45)
    c.fillStyle = light ? '#f3f2ec' : '#000000'
    c.fillRect(0, 0, w, h / 2 - open)
    c.fillRect(0, h / 2 + open, w, h)
    c.fillStyle = '#f7e01e'
    c.fillRect(0, h / 2 - open - 6, w, 6)
    c.fillRect(0, h / 2 + open, w, 6)
  }
}
