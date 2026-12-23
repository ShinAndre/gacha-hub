import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { hsrTierBeebom, parseBeebomTier } from '../../../src/main/providers/hsr/tier-beebom'
import { knownNames } from '../../../src/main/providers/known-names'
import { parseCharacters } from '../../../src/main/providers/hsr/characters'
import { providersFor } from '../../../src/main/providers/registry'
import { HSR_ALIASES, matchCharacter } from '../../../src/shared/names'
import { TierListSchema } from '../../../src/shared/schemas'

const html = readFileSync(join(__dirname, '../../../fixtures/hsr/beebom-tier.html'), 'utf8')
const chars = parseCharacters(
  JSON.parse(readFileSync(join(__dirname, '../../../fixtures/hsr/characters.json'), 'utf8'))
)
const tl = parseBeebomTier(html)
const entries = tl.modes.flatMap((m) => m.entries)

// Names Beebom lists that StarRailRes (fixture) genuinely lacks. Each must still fail to match.
const NOT_IN_STARRAILRES = new Set<string>([])

describe('parseBeebomTier', () => {
  it('has a mode, >= 20 entries, schema-valid', () => {
    expect(tl.source).toBe('Beebom')
    expect(tl.sourceUrl).toBe('https://beebom.com/honkai-star-rail-character-tier-list/')
    expect(tl.modes.length).toBeGreaterThanOrEqual(1)
    expect(entries.length).toBeGreaterThanOrEqual(20)
    expect(TierListSchema.safeParse(tl).success).toBe(true)
  })
  it('declares tiers and every entry uses one', () => {
    for (const m of tl.modes) {
      expect(m.tiers).toEqual(['SS', 'S', 'A', 'B', 'C', 'D'])
      for (const e of m.entries) expect(m.tiers).toContain(e.tier)
    }
  })
  it('has Kafka in S, no empty names', () => {
    expect(entries.find((e) => e.sourceName === 'Kafka')?.tier).toBe('S')
    for (const e of entries) expect(e.sourceName.trim()).not.toBe('')
  })
  it('reads sourceUpdated as ISO (UTC) and version', () => {
    expect(tl.sourceUpdated).toBe('2026-12-07T04:55:20.000Z')
    expect(tl.version).toBe('4.7')
  })
  it('reads tiers in th cells, and refuses names in a row of one cell or in a third column', () => {
    const list = Array.from({ length: 68 }, (_, i) => `Name ${i}`).join(', ')
    const page = (row: string): string => `<table><tr><th>Tier</th><th>Characters</th></tr>
      <tr><th rowspan="2">S</th><td>${list}</td></tr>${row}</table>`
    const known = knownNames(chars, HSR_ALIASES)
    expect(parseBeebomTier(page(''), known).modes[0].entries).toHaveLength(68)
    expect(() => parseBeebomTier(page('<tr><td>Kafka</td></tr>'), known)).toThrow(/Beebom/)
    expect(() =>
      parseBeebomTier(page('<tr><td>A</td><td>-</td><td>Kafka</td></tr>'), known)
    ).toThrow(/Beebom/)
  })
  it('when accepted, skips the row of a character no tier has, but never goes below the minimum', () => {
    const page = (
      n: number,
      note: string
    ): string => `<table><tr><th>Tier</th><th>Characters</th></tr>
      <tr><td>S</td><td>${Array.from({ length: n }, (_, i) => `Name ${i}`).join(', ')}</td></tr>
      <tr><td>Note</td><td>${note}</td></tr></table>`
    const known = knownNames(chars, HSR_ALIASES)
    expect(() => parseBeebomTier(page(68, 'Kafka coming soon'), known)).toThrow(/unreadable/)
    expect(
      parseBeebomTier(page(68, 'Kafka coming soon'), known, () => true).modes[0].entries
    ).toHaveLength(68)
    expect(() => parseBeebomTier(page(67, 'Kafka coming soon'), known, () => true)).toThrow(
      /at least 68/
    )
  })
  it.each(['', 'Best'])('throws when the label over names is "%s"', (label) => {
    const page = (tier: string): string => `<table><tr><th>Tier</th><th>Characters</th></tr>
      <tr><td>S</td><td>${Array.from({ length: 68 }, (_, i) => `Name ${i}`).join(', ')}</td></tr>
      <tr><td>${tier}</td><td>One, Two</td></tr></table>`
    expect(parseBeebomTier(page('A')).modes[0].entries).toHaveLength(70)
    expect(() => parseBeebomTier(page(label))).toThrow(/Beebom.*unreadable/)
  })
  it('skips notes, rows without names and names listed twice', () => {
    const names = Array.from({ length: 68 }, (_, i) => `Name ${i}`)
    const row = (tier: string, list: string): string => `<tr><td>${tier}</td><td>${list}</td></tr>`
    const page = `<table><tr><th>Tier</th><th>Characters</th></tr>${row('S', names.join(', '))}
      <tr><td colspan="2">Ratings change, often</td></tr>${row('Note', 'Ratings change')}${row('', '')}${row('B', ' - ')}${row('A+', 'New One, name  3, New One')}</table>`
    const [mode] = parseBeebomTier(page, knownNames(chars, HSR_ALIASES)).modes
    expect(mode.tiers).toEqual(['S', 'A+'])
    expect(mode.entries.map((e) => e.sourceName)).toEqual([...names, 'New One'])
  })
  it('throws on empty html', () => {
    expect(() => parseBeebomTier('<html></html>')).toThrow()
  })
  it('throws when fewer than 68 entries (plausibility)', () => {
    const tiny =
      '<table><tr><th>Tier</th><th>Characters</th></tr><tr><td><strong>S</strong></td><td>Kafka, Seele</td></tr></table>'
    expect(() => parseBeebomTier(tiny)).toThrow(/2 entries.*at least 68/)
  })
  it('every sourceName matches a character (with HSR_ALIASES)', () => {
    const missing = [...new Set(entries.map((e) => e.sourceName))].filter(
      (n) => !matchCharacter(n, chars, HSR_ALIASES)
    )
    expect(missing.filter((n) => !NOT_IN_STARRAILRES.has(n))).toEqual([])
    for (const n of NOT_IN_STARRAILRES) expect(missing).toContain(n)
  })
  it('the schema refuses a mode without entries and an empty tier label', () => {
    const [mode] = tl.modes
    const valid = (m: object): boolean =>
      TierListSchema.safeParse({ ...tl, modes: [mode, { ...mode, ...m }] }).success
    expect(valid({})).toBe(true)
    expect(valid({ entries: [] })).toBe(false)
    expect(valid({ tiers: [...mode.tiers, ' '] })).toBe(false)
    expect(valid({ entries: [{ ...mode.entries[0], tier: '' }] })).toBe(false)
    expect(TierListSchema.safeParse({ ...tl, modes: [] }).success).toBe(false)
  })
})

describe('hsrTierBeebom', () => {
  it('is registered with id/url', () => {
    expect(hsrTierBeebom.id).toBe('hsr.tier.beebom')
    expect(hsrTierBeebom.sourceUrl).toBe('https://beebom.com/honkai-star-rail-character-tier-list/')
    expect(providersFor('hsr').map((p) => p.id)).toContain('hsr.tier.beebom')
  })
})
