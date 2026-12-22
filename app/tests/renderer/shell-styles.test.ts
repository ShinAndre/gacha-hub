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

  it('no theme selects the "Other" row by its accessible name', () => {
    for (const theme of ['cinematico', 'collezione', 'tattico'])
      expect(read(`themes/${theme}/views.css`)).not.toContain('aria-label')
  })

  it('shell buttons have hover and focus-visible states', () => {
    expect(main).toContain('.shell-button:hover')
    expect(main).toContain('.shell-button:focus-visible')
    expect(main).toContain('.shell-button:disabled')
  })
})
