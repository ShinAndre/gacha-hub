const DAY_MS = 24 * 3600 * 1000

/** True when sourceUpdated is more than `days` older than `now`. No/unparseable date -> false (the UI then shows no source date). */
export function isStale(sourceUpdated: string | undefined, now: string, days = 30): boolean {
  if (!sourceUpdated) return false
  const t = Date.parse(sourceUpdated)
  const n = Date.parse(now)
  return !Number.isNaN(t) && !Number.isNaN(n) && n - t > days * DAY_MS
}

const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december'
]

/**
 * Parses a date as printed by a source page into an ISO UTC string, or undefined.
 * Accepts ISO 8601, "YYYY-MM-DD HH:MM:SS +/-HHMM", "December 7, 2026" and "December 7th, 2026" (read as UTC midnight).
 */
export function parseSourceDate(raw: string | undefined): string | undefined {
  if (!raw) return undefined
  const s = raw.trim()
  const spaced = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}) ([+-])(\d{2}):?(\d{2})$/.exec(s)
  const iso = spaced ? `${spaced[1]}T${spaced[2]}${spaced[3]}${spaced[4]}:${spaced[5]}` : s
  if (/^\d{4}-\d{2}-\d{2}(T|$)/.test(iso)) {
    // no zone given -> treat as UTC, never as local time
    const hasZone = /(Z|[+-]\d{2}:?\d{2})$/.test(iso)
    const t = Date.parse(iso.includes('T') && !hasZone ? `${iso}Z` : iso)
    return Number.isNaN(t) ? undefined : new Date(t).toISOString()
  }
  const m = /^([A-Za-z]+)\.? (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})/.exec(s)
  if (!m) return undefined
  const mo = MONTHS.findIndex((x) => x.startsWith(m[1].toLowerCase().slice(0, 3)))
  if (mo < 0) return undefined
  const d = new Date(Date.UTC(Number(m[3]), mo, Number(m[2])))
  return d.getUTCMonth() === mo ? d.toISOString() : undefined
}
