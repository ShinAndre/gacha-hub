import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ANIMATED_THEMES } from '../../src/shared/game-themes'
import { elementColor, onElementColor } from '../../src/shared/elements'

const src = join(__dirname, '../../src/renderer/src')
const read = (f: string): string => readFileSync(join(src, f), 'utf8')
/** `name/light` is the light version of an animated theme. */
const fileOf = (theme: string): string =>
  `themes/${theme.includes('/') ? theme : `${theme}/tokens`}.css`
const tokensOf = (theme: string): Record<string, string> =>
  Object.fromEntries(
    [...read(fileOf(theme)).matchAll(/--([\w-]+):\s*(#[0-9a-f]{6});/gi)].map((m) => [m[1], m[2]])
  )

const rgb = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
/** `top` at the given opacity over `below` */
const blend = (top: number[], below: number[], alpha: number): number[] =>
  top.map((v, i) => alpha * v + (1 - alpha) * below[i])
const lum = (c: number[]): number => {
  const [r, g, b] = c
    .map((v) => v / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: number[], b: number[]): number => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m)
  return (x + 0.05) / (y + 0.05)
}

const LIGHT = ANIMATED_THEMES.map((t) => `${t}/light`)
const THEMES = [
  ...['cinematico', 'collezione', 'tattico', 'astral', 'jade', 'ruby'],
  ...ANIMATED_THEMES
]
const DARK = ['astral', 'jade', 'ruby', ...ANIMATED_THEMES]

describe.each([...THEMES, ...LIGHT])('%s text contrast', (theme) => {
  const pairs = ['ink', 'dim', 'warn', 'ok'].flatMap((text) => [
    [text, 'bg'],
    [text, 'surface']
  ])
  it.each([...pairs, ['on-accent', 'accent']])(
    '--%s on --%s is at least 4.5:1',
    (text, surface) => {
      const t = tokensOf(theme)
      expect(contrast(rgb(t[text]), rgb(t[surface]))).toBeGreaterThanOrEqual(4.5)
    }
  )
})

describe.each([...DARK, ...LIGHT])('%s tokens', (theme) => {
  it.each([
    ['accent-text', 'bg'],
    ['accent-text', 'surface'],
    ['accent-text', 'side'],
    ['accent-text', 'active'],
    ['dim', 'side'],
    ['ink', 'active'],
    ['bg', 'warn'] // disagreement note
  ])('--%s on --%s is at least 4.5:1', (text, surface) => {
    const t = tokensOf(theme)
    expect(contrast(rgb(t[text]), rgb(t[surface]))).toBeGreaterThanOrEqual(4.5)
  })
})

describe.each(DARK)('%s files', (theme) => {
  it('imports only latin font files', () => {
    const imports = [...read(`themes/${theme}/tokens.css`).matchAll(/@import '([^']+)'/g)].map(
      (m) => m[1]
    )
    expect(imports.length).toBeGreaterThan(1)
    for (const i of imports) expect(i).toMatch(/^@fontsource\/[a-z-]+\/latin-\d00(-italic)?\.css$/)
  })

  it('views use tokens only, no literal colours', () => {
    expect(read(`themes/${theme}/views.css`)).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i)
  })
})

describe('names on the cards of the dark themes', () => {
  it.each(['astral', 'ruby'])('%s: readable on the scrim, even over white art', (theme) => {
    const t = tokensOf(theme)
    const m = /--scrim: color-mix\(in srgb, var\(--bg\) (\d+)%, transparent\);/.exec(
      read(`themes/${theme}/tokens.css`)
    )!
    expect(read(`themes/${theme}/views.css`)).toContain('var(--scrim)')
    const under = blend(rgb(t.bg), [255, 255, 255], Number(m[1]) / 100)
    expect(contrast(rgb(t.ink), under)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(rgb(t.dim), under)).toBeGreaterThanOrEqual(4.5)
  })

  it('jade: no scrim, readable on the card surface at rest and on hover', () => {
    const t = tokensOf('jade')
    const css = read('themes/jade/views.css')
    expect(css + read('themes/jade/tokens.css')).not.toContain('--scrim')
    const m =
      /\.art-card:hover \.art-card-in \{\s*background: color-mix\(in srgb, var\(--accent\) (\d+)%, var\(--surface\)\);/.exec(
        css
      )!
    const hover = blend(rgb(t.accent), rgb(t.surface), Number(m[1]) / 100)
    for (const text of ['ink', 'dim'])
      for (const under of [rgb(t.surface), hover])
        expect(contrast(rgb(t[text]), under)).toBeGreaterThanOrEqual(4.5)
  })
})

describe.each([...ANIMATED_THEMES, ...LIGHT])('%s cards', (theme) => {
  const t = tokensOf(theme)
  it('names and marks are readable on the scrim, over any picture', () => {
    expect(read(`themes/${theme.replace('/light', '')}/tokens.css`)).toContain(
      '--scrim: color-mix(in srgb, var(--bg) 94%, transparent);'
    )
    for (const picture of [
      [255, 255, 255],
      [0, 0, 0]
    ])
      for (const text of ['ink', 'accent-text'])
        expect(contrast(rgb(t[text]), blend(rgb(t.bg), picture, 0.94))).toBeGreaterThanOrEqual(4.5)
  })
  it('the dashed line of one not owned is visible', () => {
    for (const under of ['bg', 'side'])
      expect(contrast(rgb(t['line-off']), rgb(t[under]))).toBeGreaterThanOrEqual(3)
  })
  it('the text of the player is readable', () => {
    for (const text of ['ink', 'dim', 'warn'])
      expect(contrast(rgb(t[text]), rgb(t.side))).toBeGreaterThanOrEqual(4.5)
  })
})

describe('colours of the dark themes', () => {
  it('the dashed line of a not-owned Ruby card is visible on the page and on a tier row', () => {
    const t = tokensOf('ruby')
    for (const under of ['bg', 'side'])
      expect(contrast(rgb(t['line-off']), rgb(t[under]))).toBeGreaterThanOrEqual(3)
  })

  it('shared parts use tokens only', () => {
    expect(read('components/parts.css')).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i)
  })

  it('a not-owned Ruby card at 55% opacity keeps its name readable and its diamonds visible', () => {
    const t = tokensOf('ruby')
    const faded = (c: string): number[] => blend(rgb(t[c]), rgb(t.bg), 0.55)
    expect(read('themes/ruby/views.css')).toMatch(/opacity: 0?\.55;/)
    expect(contrast(faded('ink'), faded('surface-off'))).toBeGreaterThanOrEqual(4.5)
    expect(contrast(faded('mark-off'), faded('surface-off'))).toBeGreaterThanOrEqual(3)
    expect(contrast(rgb(t.accent), rgb(t.surface))).toBeGreaterThanOrEqual(3)
  })

  it('text on the element colour is readable for every element', () => {
    for (const e of [
      'Fire',
      'Ice',
      'Thunder',
      'Wind',
      'Quantum',
      'Imaginary',
      'Physical',
      'Electric',
      'Ether',
      'Lumiflux',
      'Heat',
      'Cryo',
      'Nature',
      'Ignis',
      'Alba',
      'Gravitas',
      'Glacies',
      'Ferrugo',
      'Fulmen',
      'Radiatio',
      'Void',
      'Instinct',
      'Justice',
      'Passion',
      'Order',
      'Dark',
      'Light',
      'Water'
    ])
      expect(contrast(rgb(onElementColor(e)), rgb(elementColor(e)))).toBeGreaterThanOrEqual(4.5)
  })
})

describe('music player', () => {
  it.each([...THEMES.slice(0, 6), 'animated'])(
    '%s: tokens only (black in a mask is not a colour)',
    (theme) => {
      const css = read(`themes/${theme}/player.css`).replaceAll('#000 ', '')
      expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i)
    }
  )
  it('structure: tokens only', () => {
    expect(read('components/player.css')).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i)
  })
  it('text on the Tactical radio is readable', () => {
    const t = tokensOf('tattico')
    for (const text of ['surface', 'on-ink-dim', 'accent'])
      expect(contrast(rgb(t[text]), rgb(t.ink))).toBeGreaterThanOrEqual(4.5)
  })
  it('text on the Ruby deck is readable', () => {
    const t = tokensOf('ruby')
    for (const text of ['ink', 'dim', 'warn'])
      expect(contrast(rgb(t[text]), rgb(t.side))).toBeGreaterThanOrEqual(4.5)
  })
  it('the video box is at least 200x200', () => {
    const m = /\.player-video \{[^}]*width: (\d+)px;\s*height: (\d+)px;/.exec(
      read('components/player.css')
    )!
    expect(Math.min(Number(m[1]), Number(m[2]))).toBeGreaterThanOrEqual(200)
  })
})
