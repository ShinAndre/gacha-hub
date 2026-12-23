import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const src = join(__dirname, '../../src/renderer/src')
const read = (f: string): string => readFileSync(join(src, f), 'utf8')
const main = read('assets/main.css')

describe('shared shell styles', () => {
  it('text on the accent colour always uses --on-accent', () => {
    const rules = [...main.matchAll(/\{([^}]*background: var\(--accent[^}]*)\}/g)].map((m) => m[1])
    const withText = rules.filter((r) => /[^-]color:/.test(r))
    expect(withText.length).toBeGreaterThanOrEqual(3)
    for (const rule of withText) expect(rule).toMatch(/[^-]color: var\(--on-accent/)
  })

  it.each(['cinematico', 'collezione', 'tattico'])('%s defines --on-accent', (theme) => {
    expect(read(`themes/${theme}/tokens.css`)).toMatch(/--on-accent: #[0-9a-f]{6};/i)
  })

  it('a long name in the Cinematic tier list breaks instead of running into the next one', () => {
    const rule = /\n\.cine-tier-name \{([^}]*)\}/.exec(
      read('themes/cinematico/views.css').replace(/\r/g, '')
    )?.[1]
    expect(rule).toContain('max-width: 100%')
    expect(rule).toContain('overflow-wrap: anywhere')
  })

  it('no theme selects the "Other" row by its accessible name', () => {
    for (const theme of ['cinematico', 'collezione', 'tattico'])
      expect(read(`themes/${theme}/views.css`)).not.toContain('aria-label')
  })

  it('warnings have the warn colour and nothing of the startup error', () => {
    const rules = [...main.replace(/\/\*[^]*?\*\//g, '').matchAll(/([^{}]+)\{([^}]*)\}/g)].map(
      (m) => ({
        selectors: m[1].split(',').map((s) => s.trim()),
        body: m[2]
      })
    )
    for (const name of ['.code-uncertain', '.equip-warning', '.form-error']) {
      const mine = rules.filter((r) => r.selectors.includes(name))
      expect(mine.some((r) => r.body.includes('color: var(--warn)'))).toBe(true)
      expect(
        mine.filter(
          (r) => r.selectors.includes('.startup-error') || /display: grid|15vh/.test(r.body)
        )
      ).toEqual([])
    }
  })

  it('portraits are shown whole, except the art that has no whole figure', () => {
    const at = (file: string, selector: string): string | undefined =>
      read(file).replace(/\r/g, '').split(`\n${selector} {`)[1]?.split('}')[0]
    expect(main).toMatch(/\[data-game='ef'\] \{\s*--tall-fit: cover;\s*--wide-fit: cover;/)
    expect(main).toMatch(/\[data-game='ak'\] \{\s*--tall-fit: cover;/)
    expect(at('components/parts.css', '.part-portrait')).toContain(
      'object-fit: var(--tall-fit, contain)'
    )
    expect(at('themes/tattico/views.css', '.tact-file > img')).toContain(
      'object-fit: var(--tall-fit, contain)'
    )
    expect(at('themes/ruby/views.css', '.ruby-figure .part-portrait')).toContain(
      'var(--wide-fit, contain)'
    )
    expect(at('themes/collezione/views.css', '.coll-portrait')).toContain(
      'var(--wide-fit, contain)'
    )
  })

  it.each(['cinematico', 'astral', 'jade', 'ruby'])(
    '%s is dark for scroll bars and native controls too',
    (theme) => {
      expect(read(`themes/${theme}/tokens.css`)).toContain('color-scheme: dark;')
    }
  )

  it('shell buttons have hover and focus-visible states', () => {
    expect(main).toContain('.shell-button:hover')
    expect(main).toContain('.shell-button:focus-visible')
    expect(main).toContain('.shell-button:disabled')
  })
})
