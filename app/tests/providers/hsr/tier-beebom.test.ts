import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { hsrTierBeebom, parseBeebomTier } from '../../../src/main/providers/hsr/tier-beebom'
import { parseCharacters } from '../../../src/main/providers/hsr/characters'
import { providersFor } from '../../../src/main/providers/registry'
import { HSR_ALIASES, matchCharacter } from '../../../src/shared/names'
import { TierListSchema } from '../../../src/shared/schemas'

const html = readFileSync(join(__dirname, '../../../fixtures/hsr/beebom-tier.html'), 'utf8')
const chars = parseCharacters(JSON.parse(readFileSync(join(__dirname, '../../../fixtures/hsr/characters.json'), 'utf8')))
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
  it('throws on empty html', () => {
    expect(() => parseBeebomTier('<html></html>')).toThrow()
  })
  it('throws when fewer than 20 entries (plausibility)', () => {
    const tiny = '<table><tr><th>Tier</th><th>Characters</th></tr><tr><td><strong>S</strong></td><td>Kafka, Seele</td></tr></table>'
    expect(() => parseBeebomTier(tiny)).toThrow()
  })
  it('every sourceName matches a character (with HSR_ALIASES)', () => {
    const missing = [...new Set(entries.map((e) => e.sourceName))].filter((n) => !matchCharacter(n, chars, HSR_ALIASES))
    expect(missing.filter((n) => !NOT_IN_STARRAILRES.has(n))).toEqual([])
    for (const n of NOT_IN_STARRAILRES) expect(missing).toContain(n)
  })
})

describe('hsrTierBeebom', () => {
  it('is registered with id/url', () => {
    expect(hsrTierBeebom.id).toBe('hsr.tier.beebom')
    expect(hsrTierBeebom.sourceUrl).toBe('https://beebom.com/honkai-star-rail-character-tier-list/')
    expect(providersFor('hsr').map((p) => p.id)).toContain('hsr.tier.beebom')
  })
})
