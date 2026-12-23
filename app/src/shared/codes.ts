import type { Code } from './types'
import { isStale } from './freshness'

export interface CodeReport {
  source: string
  active: { code: string; rewards: string }[]
  expired: string[]
  /** ISO date the source says it was last updated */
  sourceUpdated?: string
  /** source declares itself retired: its active list is not trusted */
  retired?: boolean
}

/** A report and when it was downloaded. */
export type DatedReport = CodeReport & { fetchedAt?: string }

/** Without a date of its own a source is as old as its copy. */
function isUntrusted(r: DatedReport, now: string): boolean {
  return r.retired === true || isStale(r.sourceUpdated ?? r.fetchedAt, now)
}

interface Acc {
  code: string
  rewards: string
  activeIn: string[]
  expiredIn: string[]
  lastSeen?: string
}

/**
 * Merges code reports from several sources. Case-insensitive.
 * active = active somewhere, expired nowhere; uncertain = active in one, expired in another;
 * expired-only codes are dropped. Retired or >30-day-old sources contribute only their expired list. Longest rewards text wins. Order: active, then uncertain.
 */
export function mergeCodes(reports: DatedReport[], now: string): Code[] {
  const map = new Map<string, Acc>()
  const get = (code: string): Acc => {
    const key = code.trim().toUpperCase()
    let a = map.get(key)
    if (!a) {
      a = { code: code.trim(), rewards: '', activeIn: [], expiredIn: [] }
      map.set(key, a)
    }
    return a
  }
  for (const r of reports) {
    const stale = isUntrusted(r, now)
    for (const c of stale ? [] : r.active) {
      const a = get(c.code)
      if (!a.activeIn.includes(r.source)) a.activeIn.push(r.source)
      if (r.fetchedAt && r.fetchedAt > (a.lastSeen ?? '')) a.lastSeen = r.fetchedAt
      if (c.rewards.length > a.rewards.length) a.rewards = c.rewards
    }
    for (const code of r.expired) {
      const a = get(code)
      if (!a.expiredIn.includes(r.source)) a.expiredIn.push(r.source)
    }
  }
  const out: Code[] = []
  for (const a of map.values()) {
    if (a.activeIn.length === 0) continue
    out.push({
      code: a.code,
      rewards: a.rewards,
      status: a.expiredIn.length === 0 ? 'active' : 'uncertain',
      seenActiveIn: a.activeIn,
      seenExpiredIn: a.expiredIn,
      lastSeen: a.lastSeen
    })
  }
  return [
    ...out.filter((c) => c.status === 'active'),
    ...out.filter((c) => c.status === 'uncertain')
  ]
}
