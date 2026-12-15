import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { hsrTierPrydwen, parsePrydwenTier } from '../../../src/main/providers/hsr/tier-prydwen'
import { parseCharacters } from '../../../src/main/providers/hsr/characters'
import { providersFor } from '../../../src/main/providers/registry'
import { HSR_ALIASES, matchCharacter } from '../../../src/shared/names'
import { TierListSchema } from '../../../src/shared/schemas'

const html = readFileSync(join(__dirname, '../../../fixtures/hsr/prydwen-tier.html'), 'utf8')
const chars = parseCharacters(JSON.parse(readFileSync(join(__dirname, '../../../fixtures/hsr/characters.json'), 'utf8')))
const tl = parsePrydwenTier(html)

// Characters Prydwen lists that StarRailRes (fixture) does not have yet: genuinely new releases,
// not naming differences. Each must still fail to match; the list is checked for staleness below.
const NOT_IN_STARRAILRES = new Set<string>([])

describe('parsePrydwenTier', () => {
  it('has at least one mode, source and absolute url', () => {
    expect(tl.modes.length).toBeGreaterThanOrEqual(1)
    expect(tl.source).toBe('Prydwen')
    expect(tl.sourceUrl).toBe('https://www.prydwen.gg/star-rail/tier-list')
    expect(TierListSchema.safeParse(tl).success).toBe(true)
  })
  it('names the mode as the page shows it', () => expect(tl.modes[0].mode).toBe('Memory of Chaos'))
  it('every entry tier is declared by the page', () => {
    for (const m of tl.modes) {
      expect(m.tiers).toEqual(['T0', 'T0.5', 'T1', 'T1.5', 'T2', 'T3', 'T4', 'T5'])
      for (const e of m.entries) expect(m.tiers).toContain(e.tier)
    }
  })
  it('has Kafka with icon and role', () => {
    const k = tl.modes[0].entries.find((e) => e.sourceName === 'Kafka')!
    expect(k).toBeDefined()
    expect(k.characterId).toBeNull()
    expect(k.sourceIcon).toMatch(/^https:\/\//)
    expect(k.role).toBeTruthy()
  })
  it('no empty sourceName, all icons absolute https', () => {
    for (const e of tl.modes.flatMap((m) => m.entries)) {
      expect(e.sourceName.trim()).not.toBe('')
      if (e.sourceIcon) expect(e.sourceIcon).toMatch(/^https:\/\//)
    }
  })
  it('throws on empty or layout-changed html', () => {
    expect(() => parsePrydwenTier('<html></html>')).toThrow()
    expect(() => parsePrydwenTier('<div class="custom-tier-list-hsr"></div>')).toThrow()
  })
  it('every sourceName matches a character (with HSR_ALIASES)', () => {
    const missing = [...new Set(tl.modes.flatMap((m) => m.entries.map((e) => e.sourceName)))].filter(
      (n) => !matchCharacter(n, chars, HSR_ALIASES)
    )
    expect(missing.filter((n) => !NOT_IN_STARRAILRES.has(n))).toEqual([])
    for (const n of NOT_IN_STARRAILRES) expect(missing).toContain(n)
  })
  it('aliases are not applied without being passed', () => {
    expect(matchCharacter('Aha', chars)).toBeNull()
    expect(matchCharacter('Aha', chars, HSR_ALIASES)?.name).toBe('Aeon ★ Aha')
  })
  it('both March 7th forms resolve to distinct characters', () => {
    const a = matchCharacter('March 7th', chars, HSR_ALIASES)
    const b = matchCharacter('March 7th • The Hunt', chars, HSR_ALIASES)
    expect(a?.id).toBe('1001')
    expect(b?.id).toBe('1224')
  })
})

describe('hsrTierPrydwen', () => {
  it('is registered with the right id/url', () => {
    expect(hsrTierPrydwen.id).toBe('hsr.tier.prydwen')
    expect(hsrTierPrydwen.sourceUrl).toBe('https://www.prydwen.gg/star-rail/tier-list')
    expect(providersFor('hsr').map((p) => p.id)).toContain('hsr.tier.prydwen')
  })
})

describe('TierListSchema', () => {
  it('rejects a mode with no entries', () => {
    expect(TierListSchema.safeParse({ source: 's', sourceUrl: 'u', modes: [{ mode: 'm', tiers: ['T0'], entries: [] }] }).success).toBe(false)
  })
})
