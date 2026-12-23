import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { hsrTierGame8, parseGame8Tier } from '../../../src/main/providers/hsr/tier-game8'
import { knownNames } from '../../../src/main/providers/known-names'
import { parseCharacters } from '../../../src/main/providers/hsr/characters'
import { providersFor } from '../../../src/main/providers/registry'
import { HSR_ALIASES, matchCharacter } from '../../../src/shared/names'
import { TierListSchema } from '../../../src/shared/schemas'

const html = readFileSync(join(__dirname, '../../../fixtures/hsr/game8-tier.html'), 'utf8')
const chars = parseCharacters(
  JSON.parse(readFileSync(join(__dirname, '../../../fixtures/hsr/characters.json'), 'utf8'))
)
const tl = parseGame8Tier(html)
const entries = tl.modes.flatMap((m) => m.entries)

// Names Game8 lists that StarRailRes (fixture) genuinely lacks (new releases / non-roster entries).
// Each must still fail to match; checked for staleness below.
const NOT_IN_STARRAILRES = new Set<string>([])

describe('parseGame8Tier', () => {
  it('has a mode, >= 20 entries, schema-valid', () => {
    expect(tl.source).toBe('Game8')
    expect(tl.sourceUrl).toBe('https://game8.co/games/Honkai-Star-Rail/archives/409604')
    expect(tl.modes.length).toBeGreaterThanOrEqual(1)
    expect(entries.length).toBeGreaterThanOrEqual(20)
    expect(TierListSchema.safeParse(tl).success).toBe(true)
  })
  it('declares the tiers of the page and every entry uses one', () => {
    for (const m of tl.modes) {
      expect(m.tiers).toEqual(['SS', 'S+', 'S', 'A', 'B', 'C'])
      for (const e of m.entries) expect(m.tiers).toContain(e.tier)
    }
  })
  it('has Kafka in S+, no empty names', () => {
    expect(entries.find((e) => e.sourceName === 'Kafka')?.tier).toBe('S+')
    for (const e of entries) expect(e.sourceName.trim()).not.toBe('')
  })
  it('takes no picture from img.game8.co, which does not allow it', () => {
    expect(entries.filter((e) => e.sourceIcon)).toEqual([])
  })
  it('reads sourceUpdated as ISO (UTC) and version from the title', () => {
    expect(tl.sourceUpdated).toBe('2026-12-07T05:45:05.000Z')
    expect(tl.version).toBe('4.7')
  })
  it.each(['', 'Best', 'Icon'])('throws when the label over characters is "%s"', (label) => {
    // the text next to the picture still says "S+ Tier"
    const page = html.replace(/(<th[^>]*>\s*<img[^>]*alt=")S\+ Tier"/, `$1${label}"`)
    expect(page).not.toBe(html)
    expect(() => parseGame8Tier(page)).toThrow(/Game8.*tier label/)
  })
  it('keeps one or two characters without a name in their tier and refuses more', () => {
    const blank = (n: number): string => {
      let left = n
      return html.replace(/alt="Star Rail - [^"]*"/g, (alt) => (left-- > 0 ? 'alt=""' : alt))
    }
    const two = parseGame8Tier(blank(2)).modes[0].entries
    expect(two).toHaveLength(entries.length)
    expect(
      two.filter((e) => e.sourceName === 'Name missing at the source').map((e) => e.tier)
    ).toEqual(['SS', 'SS'])
    expect(() => parseGame8Tier(blank(3))).toThrow(/Game8.*3/)
  })
  it('a badge before the picture of a known character is not its name', () => {
    const page = html.replace('alt="Star Rail - Kafka"', 'alt="NEW"><img alt="Star Rail - Kafka"')
    expect(page).not.toBe(html)
    expect(parseGame8Tier(page, knownNames(chars, HSR_ALIASES))).toEqual(tl)
  })
  it('throws on empty html', () => {
    expect(() => parseGame8Tier('<html></html>')).toThrow()
  })
  it('throws when fewer than 70 entries (plausibility)', () => {
    const tiny =
      '<table><tr><th>Tier</th><th>Characters</th></tr><tr><th>S Tier</th><td><a class="a-link" href="x"><img alt="Star Rail - Kafka"></a></td></tr></table>'
    expect(() => parseGame8Tier(tiny)).toThrow()
    const rows = html.split(/(?=<tr)/)
    const lost = rows.findIndex((r) => /alt="S\+ Tier"/.test(r))
    expect(() => parseGame8Tier(rows.filter((_, i) => i !== lost).join(''))).toThrow(/at least 70/)
  })
  it('every sourceName matches a character (with HSR_ALIASES)', () => {
    const missing = [...new Set(entries.map((e) => e.sourceName))].filter(
      (n) => !matchCharacter(n, chars, HSR_ALIASES)
    )
    expect(missing.filter((n) => !NOT_IN_STARRAILRES.has(n))).toEqual([])
    for (const n of NOT_IN_STARRAILRES) expect(missing).toContain(n)
  })
})

describe('hsrTierGame8', () => {
  it('is registered with id/url; prydwen is gone', () => {
    expect(hsrTierGame8.id).toBe('hsr.tier.game8')
    expect(hsrTierGame8.sourceUrl).toBe('https://game8.co/games/Honkai-Star-Rail/archives/409604')
    const ids = providersFor('hsr').map((p) => p.id)
    expect(ids).toContain('hsr.tier.game8')
    expect(ids).not.toContain('hsr.tier.prydwen')
  })
})

describe('Trailblazer / March 7th aliases', () => {
  const nm = (s: string): string | undefined => matchCharacter(s, chars, HSR_ALIASES)?.name
  it('Game8 element names and Beebom path names land on the same form', () => {
    expect(nm('Trailblazer (Ice)')).toBe('Trailblazer (Remembrance)')
    expect(nm('Remembrance Trailblazer')).toBe('Trailblazer (Remembrance)')
    expect(nm('Trailblazer (Lightning)')).toBe(nm('Elation Trailblazer'))
    expect(nm('Trailblazer')).toBe(nm('Destruction Trailblazer'))
  })
  it('March 7th forms stay distinct', () => {
    expect(nm('March 7th (Imaginary)')).toBe('March 7th (The Hunt)')
    expect(nm('Hunt March 7th')).toBe('March 7th (The Hunt)')
    expect(nm('March 7th')).toBe('March 7th')
  })
})
