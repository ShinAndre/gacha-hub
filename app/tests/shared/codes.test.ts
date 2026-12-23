import { describe, expect, it } from 'vitest'
import { mergeCodes, type DatedReport as CodeReport } from '../../src/shared/codes'

const NOW = '2026-12-15T10:00:00.000Z'
const hoyo = (active: CodeReport['active'], expired: string[] = []): CodeReport => ({
  source: 'hoyo-codes',
  active,
  expired,
  fetchedAt: NOW
})
const pg = (active: CodeReport['active'], expired: string[] = []): CodeReport => ({
  source: 'PocketGamer',
  active,
  expired
})

describe('mergeCodes', () => {
  it('active in hoyo, absent in PocketGamer: active', () => {
    const r = mergeCodes([hoyo([{ code: 'A', rewards: '60 jade' }]), pg([])], NOW)
    expect(r).toEqual([
      {
        code: 'A',
        rewards: '60 jade',
        status: 'active',
        seenActiveIn: ['hoyo-codes'],
        seenExpiredIn: [],
        lastSeen: NOW
      }
    ])
  })
  it('STARRAILGIFT active in hoyo, expired in PocketGamer: uncertain', () => {
    const r = mergeCodes(
      [hoyo([{ code: 'STARRAILGIFT', rewards: 'x' }]), pg([], ['STARRAILGIFT'])],
      NOW
    )
    expect(r).toHaveLength(1)
    expect(r[0].status).toBe('uncertain')
    expect(r[0].seenExpiredIn).toEqual(['PocketGamer'])
    expect(r[0].seenActiveIn).toEqual(['hoyo-codes'])
  })
  it('expired-only code is excluded', () => {
    expect(mergeCodes([hoyo([], ['OLD']), pg([], ['old'])], NOW)).toEqual([])
  })
  it('case-insensitive: abc and ABC are one entry', () => {
    const r = mergeCodes(
      [hoyo([{ code: 'abc', rewards: '' }]), pg([{ code: 'ABC', rewards: '' }])],
      NOW
    )
    expect(r).toHaveLength(1)
    expect(r[0].seenActiveIn).toEqual(['hoyo-codes', 'PocketGamer'])
  })
  it('longest rewards wins', () => {
    const r = mergeCodes(
      [hoyo([{ code: 'A', rewards: 'short' }]), pg([{ code: 'a', rewards: 'much longer text' }])],
      NOW
    )
    expect(r[0].rewards).toBe('much longer text')
  })
  it('active before uncertain', () => {
    const r = mergeCodes(
      [
        hoyo([
          { code: 'U', rewards: '' },
          { code: 'A', rewards: '' }
        ]),
        pg([], ['U'])
      ],
      NOW
    )
    expect(r.map((c) => c.code)).toEqual(['A', 'U'])
  })
  it('a code was seen when the newest source that lists it as active was read, not now', () => {
    const at = (r: CodeReport, fetchedAt: string): CodeReport => ({ ...r, fetchedAt })
    const [older, old] = ['2026-12-10T10:00:00.000Z', '2026-12-12T10:00:00.000Z']
    const code = [{ code: 'A', rewards: '' }]
    const seen = (reports: CodeReport[]): (string | undefined)[] =>
      mergeCodes(reports, NOW).map((c) => c.lastSeen)
    expect(seen([at(hoyo(code), old), at(pg(code), older)])).toEqual([old])
    expect(seen([at(hoyo(code), older), at(pg([], ['A']), old)])).toEqual([older])
  })
  it('without a date of its own a source is as old as its copy', () => {
    const copy = { ...hoyo([{ code: 'A', rewards: '' }]), fetchedAt: '2026-11-01T10:00:00.000Z' }
    expect(mergeCodes([copy], NOW)).toEqual([])
    expect(mergeCodes([{ ...copy, sourceUpdated: '2026-12-10' }], NOW)).toHaveLength(1)
  })
  it('no reports: empty', () => expect(mergeCodes([], NOW)).toEqual([]))
  it('retired source adds no active codes but can demote', () => {
    const old: CodeReport = {
      source: 'PG',
      active: [
        { code: 'ONLYOLD', rewards: '' },
        { code: 'A', rewards: '' }
      ],
      expired: ['A'],
      retired: true
    }
    const r = mergeCodes([hoyo([{ code: 'A', rewards: '' }]), old], NOW)
    expect(r.map((c) => [c.code, c.status])).toEqual([['A', 'uncertain']])
  })
  it('source older than 30 days is ignored for active', () => {
    const old: CodeReport = {
      source: 'PG',
      active: [{ code: 'X', rewards: '' }],
      expired: [],
      sourceUpdated: '2026-10-04'
    }
    expect(mergeCodes([old], NOW)).toEqual([])
    expect(mergeCodes([{ ...old, sourceUpdated: '2026-12-10' }], NOW)).toHaveLength(1)
  })
  it('past its end date a code is no longer active, and is uncertain when another source still lists it', () => {
    const dated = pg([{ code: 'A', rewards: '', expires: '2026-12-14T23:59:59.000Z' }])
    expect(mergeCodes([dated], NOW)).toEqual([])
    const both = mergeCodes([hoyo([{ code: 'A', rewards: '' }]), dated], NOW)
    expect(both.map((c) => [c.status, c.seenExpiredIn])).toEqual([['uncertain', ['PocketGamer']]])
  })
  it('gives the first of the end dates still to come', () => {
    const until = (expires: string): { code: string; rewards: string; expires: string }[] => [
      { code: 'A', rewards: '', expires }
    ]
    const r = mergeCodes([hoyo(until('2027-01-31')), pg(until('2026-12-31'))], NOW)
    expect(r[0].expires).toBe('2026-12-31')
  })
})
