import { describe, expect, it } from 'vitest'
import { providersFor } from '../../../src/main/providers/registry'
import { parseZzzCharacters } from '../../../src/main/providers/zzz/characters'
import { parseZzzGame8Tier } from '../../../src/main/providers/zzz/tier-game8'
import { parseZzzPocketTacticsTier } from '../../../src/main/providers/zzz/tier-pockettactics'
import { TierListSchema } from '../../../src/shared/schemas'
import { KNOWN_SOURCES } from '../../../src/shared/sources'
import { disagreements, resolveTier, tierOrdinal, unratedCharacters } from '../../../src/shared/tiers'
import { tierCounts } from '../tier-counts'
import { fixture, json } from './zzz'

const chars = parseZzzCharacters(json('avatars.json'), json('locs.json'))
const game8 = parseZzzGame8Tier(fixture('game8-tier.html'))
const pt = parseZzzPocketTacticsTier(fixture('pockettactics-tier.html'))
const lists = [game8, pt].map((l) => resolveTier(l, chars, 'zzz'))

describe('Game8', () => {
  it('has one mode per table with the tiers of the page', () => {
    expect(game8.modes.map((m) => m.mode)).toEqual(['Overall', 'DPS', 'Stun', 'Supporter'])
    expect(tierCounts(game8.modes[0])).toEqual({ T0: 17, 'T1+': 21, T1: 14, T2: 8, T3: 3, T4: 1 })
    expect(game8.modes.slice(1).map((m) => m.entries.length)).toEqual([38, 13, 18])
    expect(TierListSchema.safeParse(game8).success).toBe(true)
  })
  it('has the date and version of the page', () => {
    expect(game8.sourceUpdated).toMatch(/^2026-12-21T/)
    expect(game8.version).toBe('3.4')
  })
  it('throws below 40 characters in Overall, whatever the other modes have', () => {
    const page = fixture('game8-tier.html')
    expect(() => parseZzzGame8Tier(page.replace('>Agents<', '>Units<'))).toThrow(/Game8/)
    expect(() => parseZzzGame8Tier('<html></html>')).toThrow()
  })
})

describe('Pocket Tactics', () => {
  it('splits the names, also where the space after the comma is missing', () => {
    expect(pt.modes.map((m) => m.mode)).toEqual(['Overall'])
    expect(tierCounts(pt.modes[0])).toEqual({ SS: 15, S: 17, A: 20, B: 6, C: 5 })
    const names = pt.modes[0].entries.map((e) => e.sourceName)
    expect(names).toEqual(expect.arrayContaining(['Remielle', 'Norma', 'Lighter']))
    expect(TierListSchema.safeParse(pt).success).toBe(true)
  })
  it('has the date of the page and no version', () => {
    expect(pt.sourceUpdated).toBe('2026-12-02T11:42:18.000Z')
    expect(pt.version).toBeUndefined()
  })
  it('throws below 40 characters', () => {
    const row = `<tr><td>S</td><td>${Array.from({ length: 39 }, (_, i) => `Name ${i}`).join(', ')}</td></tr>`
    const page = (rows: string): string => `<table><tr><td>Rank</td><td>Character</td></tr>${rows}</table>`
    expect(() => parseZzzPocketTacticsTier(page(row))).toThrow(/39 entries/)
    expect(parseZzzPocketTacticsTier(page(`${row}<tr><td>A</td><td>One more, -</td></tr>`)).modes[0].entries).toHaveLength(40)
  })
})

describe('both lists', () => {
  it('every name is an agent and every tier is on the scale', () => {
    const entries = lists.flatMap((l) => l.modes.flatMap((m) => m.entries.map((e) => ({ ...e, source: l.source }))))
    expect(entries.filter((e) => !e.characterId).map((e) => e.sourceName)).toEqual([])
    expect(entries.filter((e) => tierOrdinal('zzz', e.source, e.tier) === null)).toEqual([])
  })
  it('agree on every agent within one level', () => expect([...disagreements(lists)]).toEqual([]))
  it('only Kafka is not rated', () => {
    expect(unratedCharacters(chars, lists).map((c) => c.name)).toEqual(['Kafka'])
  })
  it('the providers are registered in the order of the known sources', () => {
    const ids = ['zzz.characters', 'zzz.tier.game8', 'zzz.tier.pockettactics']
    expect(providersFor('zzz').map((p) => p.id)).toEqual(ids)
    expect(KNOWN_SOURCES.zzz?.map((s) => s.id)).toEqual(ids)
    expect(KNOWN_SOURCES.zzz?.map((s) => s.label)).toEqual(providersFor('zzz').map((p) => p.label))
  })
})
