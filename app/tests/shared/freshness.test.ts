import { describe, expect, it } from 'vitest'
import { isStale } from '../../src/shared/freshness'

const now = '2026-12-17T12:00:00Z'
const ago = (d: number): string => new Date(Date.parse(now) - d * 24 * 3600 * 1000).toISOString()

describe('isStale', () => {
  it('31 days old is stale', () => expect(isStale(ago(31), now)).toBe(true))
  it('29 days old is fresh', () => expect(isStale(ago(29), now)).toBe(false))
  it('undefined date is not stale', () => expect(isStale(undefined, now)).toBe(false))
  it('unparseable date is not stale', () => expect(isStale('garbage', now)).toBe(false))
  it('honors custom days', () => {
    expect(isStale(ago(8), now, 7)).toBe(true)
    expect(isStale(ago(6), now, 7)).toBe(false)
  })
})

import { parseSourceDate } from '../../src/shared/freshness'
describe('parseSourceDate', () => {
  it('ISO with offset to UTC', () =>
    expect(parseSourceDate('2026-12-07T10:25:20+05:30')).toBe('2026-12-07T04:55:20.000Z'))
  it('space-separated offset', () =>
    expect(parseSourceDate('2026-12-07 00:45:05 -0500')).toBe('2026-12-07T05:45:05.000Z'))
  it('English long date as UTC midnight', () =>
    expect(parseSourceDate('December 7, 2026')).toBe('2026-12-07T00:00:00.000Z'))
  it('ordinal days', () => {
    expect(parseSourceDate('December 15th, 2026')).toBe('2026-12-15T00:00:00.000Z')
    expect(parseSourceDate('June 1st, 2026')).toBe('2026-06-01T00:00:00.000Z')
    expect(parseSourceDate('June 22nd 2026')).toBe('2026-06-22T00:00:00.000Z')
    expect(parseSourceDate('June 3rd, 2026')).toBe('2026-06-03T00:00:00.000Z')
  })
  it('zone-less datetime is UTC', () =>
    expect(parseSourceDate('2026-12-07T10:00:00')).toBe('2026-12-07T10:00:00.000Z'))
  it('garbage and impossible dates -> undefined', () => {
    expect(parseSourceDate('garbage')).toBeUndefined()
    expect(parseSourceDate('February 31, 2026')).toBeUndefined()
    expect(parseSourceDate(undefined)).toBeUndefined()
  })
})
