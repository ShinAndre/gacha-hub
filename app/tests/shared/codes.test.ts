import { describe, expect, it } from 'vitest'
import { mergeCodes, type CodeReport } from '../../src/shared/codes'

const NOW = '2026-12-15T10:00:00.000Z'
const hoyo = (active: { code: string; rewards: string }[], expired: string[] = []): CodeReport => ({
  source: 'hoyo-codes',
  active,
  expired
})
const pg = (active: { code: string; rewards: string }[], expired: string[] = []): CodeReport => ({
  source: 'PocketGamer',
  active,
  expired
})

describe('mergeCodes', () => {
  it('active in hoyo, absent in PocketGamer: active', () => {
    const r = mergeCodes([hoyo([{ code: 'A', rewards: '60 jade' }]), pg([])], NOW)
    expect(r).toEqual([
      { code: 'A', rewards: '60 jade', status: 'active', seenActiveIn: ['hoyo-codes'], seenExpiredIn: [], lastSeen: NOW }
    ])
  })
  it('STARRAILGIFT active in hoyo, expired in PocketGamer: uncertain', () => {
    const r = mergeCodes([hoyo([{ code: 'STARRAILGIFT', rewards: 'x' }]), pg([], ['STARRAILGIFT'])], NOW)
    expect(r).toHaveLength(1)
    expect(r[0].status).toBe('uncertain')
    expect(r[0].seenExpiredIn).toEqual(['PocketGamer'])
    expect(r[0].seenActiveIn).toEqual(['hoyo-codes'])
  })
  it('expired-only code is excluded', () => {
    expect(mergeCodes([hoyo([], ['OLD']), pg([], ['old'])], NOW)).toEqual([])
  })
  it('case-insensitive: abc and ABC are one entry', () => {
    const r = mergeCodes([hoyo([{ code: 'abc', rewards: '' }]), pg([{ code: 'ABC', rewards: '' }])], NOW)
    expect(r).toHaveLength(1)
    expect(r[0].seenActiveIn).toEqual(['hoyo-codes', 'PocketGamer'])
  })
  it('longest rewards wins', () => {
    const r = mergeCodes([hoyo([{ code: 'A', rewards: 'short' }]), pg([{ code: 'a', rewards: 'much longer text' }])], NOW)
    expect(r[0].rewards).toBe('much longer text')
  })
  it('active before uncertain', () => {
    const r = mergeCodes(
      [hoyo([{ code: 'U', rewards: '' }, { code: 'A', rewards: '' }]), pg([], ['U'])],
      NOW
    )
    expect(r.map((c) => c.code)).toEqual(['A', 'U'])
  })
  it('no reports: empty', () => expect(mergeCodes([], NOW)).toEqual([]))
})
