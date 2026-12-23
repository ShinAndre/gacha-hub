import { describe, expect, it, vi } from 'vitest'
import { parseBd2Characters } from '../../../src/main/providers/bd2/characters'
import { parseBd2PocketgamerTier } from '../../../src/main/providers/bd2/tier-pocketgamer'
import { providersFor } from '../../../src/main/providers/registry'
import { TierListSchema } from '../../../src/shared/schemas'
import { KNOWN_SOURCES } from '../../../src/shared/sources'
import { disagreements, resolveTier, tierOrdinal } from '../../../src/shared/tiers'
import { tierCounts } from '../tier-counts'
import { fixture } from './bd2'

const chars = parseBd2Characters([fixture('characters-1.html'), fixture('characters-2.html')])
const page = fixture('pocketgamer-tier.html')
const pg = parseBd2PocketgamerTier(page)
const list = resolveTier(pg, chars, 'bd2')
const entryOf = (name: string): { tier: string; note?: string[] } | undefined => {
  const id = chars.find((c) => c.name === name)?.id
  const e = list.modes[0].entries.find((x) => x.characterId === id)
  return e && { tier: e.tier, ...(e.note ? { note: e.note } : {}) }
}
/** What a name written like this on the page becomes. */
const read = (sourceName: string): { name?: string; note?: string[] } => {
  const one = { ...pg, modes: [{ mode: 'Overall', tiers: ['S'], entries: [{ characterId: null, sourceName, tier: 'S' }] }] }
  const e = resolveTier(one, chars, 'bd2').modes[0].entries[0]
  return { name: chars.find((c) => c.id === e.characterId)?.name, note: e.note }
}

describe('PocketGamer', () => {
  it('reads the tables of costumes and those by element', () => {
    expect(pg.modes.map((m) => m.mode)).toEqual(['Overall'])
    expect(tierCounts(pg.modes[0])).toEqual({ S: 42, A: 34, 'A-': 17, 'B/C': 27 })
    expect(TierListSchema.safeParse(pg).success).toBe(true)
  })
  it('has the date and version of the page', () => {
    expect(pg.sourceUpdated).toBe('2026-12-15T00:00:00.000Z')
    expect(pg.version).toBe('2.38.11')
  })
  it('throws when a heading is no known tier or a tier is missing', () => {
    expect(() => parseBd2PocketgamerTier(page.replace('A tier - the', 'Best - the'))).toThrow(/PocketGamer.*Best - the/)
    const parts = page.split(/(?=<div class="list-entry">)/)
    const lost = parts.filter((p) => !p.includes('Honourable')).join('')
    expect(() => parseBd2PocketgamerTier(lost)).toThrow(/PocketGamer.*"A"/)
    // the heading alone is lost: its table must not count for the tier above
    const headless = page.replace(/<h3>[^<]*Honourable[^<]*(?:<(?!\/h3)[^>]*>[^<]*)*<\/h3>/, '<h3>More</h3>')
    expect(headless).not.toBe(page)
    expect(() => parseBd2PocketgamerTier(headless)).toThrow(/PocketGamer.*"More \|/)
    expect(() => parseBd2PocketgamerTier('<html></html>')).toThrow(/PocketGamer/)
  })
  it.each(['S+', 'SSS', 'SS'])('a tier "%s" that is not on the scale keeps its place on the page and is logged', (tier) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const table = '<table><tr><td>Element</td><td>Characters</td></tr><tr><td>Fire</td><td>Roxy, Rigenette</td></tr></table>'
    const read = parseBd2PocketgamerTier(page.replace('<div class="list-entry">', `<h3>0 ${tier} tier - the new ones</h3>${table}$&`))
    expect(read.modes[0].tiers).toEqual([tier, 'S', 'A', 'A-', 'B/C'])
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(`"${tier}"`))
    const best = resolveTier(read, chars, 'bd2').modes[0].entries.filter((e) => /^(Roxy|Rigenette)$/.test(e.sourceName))
    expect(best.map((e) => e.tier)).toEqual([tier, tier])
    warn.mockRestore()
  })
  it('throws when a row has more or fewer cells than the header', () => {
    const [cell, first] = ['<td>Violent Student Kry</td>', 'Alec, Anastasia, Loen']
    expect(pg.modes[0].entries.map((e) => e.sourceName)).toContain('Violent Student Kry')
    for (const changed of [
      page.replace(cell, ''),
      page.replace(cell, `<td>1</td>${cell}`),
      page.replace(first, `Fire</td><td>${first}`)
    ]) {
      expect(changed).not.toBe(page)
      expect(() => parseBd2PocketgamerTier(changed)).toThrow(/PocketGamer.*cells/)
    }
    // without its own start tag, as the page has had it, the row is still one
    const bare = page.replace(`<tr>${cell}`, cell)
    expect(bare).not.toBe(page)
    expect(parseBd2PocketgamerTier(bare)).toEqual(pg)
  })
  it('throws when the columns of a tier table change', () => {
    expect(() => parseBd2PocketgamerTier(page.replace(/Explanation/, 'Character'))).not.toThrow()
    const moved = page.replace(/(<td>(?:\s|<\w+>)*)Character(?!s)/, '$1Element')
    expect(moved).not.toBe(page)
    expect(() => parseBd2PocketgamerTier(moved)).toThrow(/PocketGamer.*table/)
  })
  it('throws when a name or a list of names is blank, a dash is an empty element', () => {
    const blank = (n: string): string => page.replace(new RegExp(`(<td>[^<]*(?:<\\w+>)*\\s*)${n}`), '$1')
    for (const cell of ['Levia', 'Wiggle', 'Alec, Anastasia, Loen', 'Lucrezia']) {
      expect(blank(cell)).not.toBe(page)
      expect(() => parseBd2PocketgamerTier(blank(cell))).toThrow(/PocketGamer.*blank cell/)
    }
    expect(() => parseBd2PocketgamerTier(page.replace('Alec, Anastasia, Loen', '-'))).not.toThrow()
  })
  it('throws when the page is cut off', () => {
    const last = page.lastIndexOf('</table>')
    expect(() => parseBd2PocketgamerTier(page.slice(0, last))).toThrow(/PocketGamer.*not closed/)
  })
  it('throws wherever the page is cut off, also between two tables of a tier', () => {
    for (let end = page.indexOf('</h1>'); end < page.lastIndexOf('</html>'); end += 41)
      expect(() => parseBd2PocketgamerTier(page.slice(0, end)), `cut at ${end}`).toThrow(/PocketGamer/)
    const last = page.lastIndexOf('</table>')
    const between = page.slice(0, page.lastIndexOf('</table>', last - 1) + '</table>'.length)
    expect(() => parseBd2PocketgamerTier(between)).toThrow(/PocketGamer.*cut off/)
  })
  it('throws below 83 different names, however often they are repeated', () => {
    let left = 40
    const few = page.replace(/<tr>\s*<td>[\s\S]*?<\/tr>/g, (tr) =>
      /Character|Element/.test(tr) || left-- <= 0 ? tr : tr.replace(/<td>[\s\S]*?<\/td>/, '<td>Levia</td>')
    )
    expect(() => parseBd2PocketgamerTier(few)).toThrow(/7\d entries.*at least 83/)
  })
})

describe('by character', () => {
  it('every name is a character and every tier is on the scale', () => {
    const { entries } = list.modes[0]
    expect(entries.filter((e) => !e.characterId).map((e) => e.sourceName)).toEqual([])
    expect(entries.filter((e) => tierOrdinal('bd2', 'PocketGamer', e.tier) === null)).toEqual([])
    expect(new Set(entries.map((e) => e.characterId)).size).toBe(entries.length)
    expect(disagreements([list]).size).toBe(0)
  })
  it('a character has its best tier and every costume with that tier as note', () => {
    expect(entryOf('Aquila')).toEqual({ tier: 'S', note: ['Sealed Desires Aquila'] })
    expect(entryOf('Tyr')).toEqual({ tier: 'A', note: ['Innocent Bunny Tyr', 'Starlight Guardian Tyr'] })
    expect(entryOf('Andrew')).toEqual({ tier: 'A', note: ['Specialist Andrew', 'Andrew'] })
    expect(entryOf('Roxy')).toEqual({ tier: 'S' })
    expect(entryOf('Rigenette')).toEqual({ tier: 'B/C' })
  })
  it.each([
    ['Palette (Shattered Dream)', 'Palette', true],
    ['Samay (Kind Liberator)', 'Samay', true],
    ['Mamonir (Night of Death)', 'Mamonir', true],
    ['Willhelmina (Splash Queen)', 'Wilhelmina', true],
    ['The Descendant of the Great Witch Celia', 'Celia', true],
    ['Boo Ghost Grnahildr', 'Granhildr', true],
    ['Deserted Flower Sylvia', 'Sylvia', true],
    ['Golbin Slayer', 'Goblin Slayer', false],
    ['Liartris', 'Liatris', false],
    ['Rignette', 'Rigenette', false],
    ['Loen (Avatar)', 'Loen', false],
    ['Nebris (Avatar)', 'Nebris', false]
  ])('"%s" is %s', (written, name, costume) => {
    expect(read(written)).toEqual({ name, note: costume ? [written] : undefined })
  })
  it('a name it does not know stays, without a character', () => {
    expect(read('Brand New Costume Somebody')).toEqual({ name: undefined, note: undefined })
  })
  it('the providers are registered in the order of the known sources', () => {
    const ids = ['bd2.characters', 'bd2.tier.pocketgamer']
    expect(providersFor('bd2').map((p) => p.id)).toEqual(ids)
    expect(KNOWN_SOURCES.bd2?.map((s) => s.id)).toEqual(ids)
    expect(KNOWN_SOURCES.bd2?.map((s) => s.label)).toEqual(providersFor('bd2').map((p) => p.label))
  })
})
