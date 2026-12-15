import type { Code } from './types'

export interface CodeReport {
  source: string
  active: { code: string; rewards: string }[]
  expired: string[]
}

interface Acc {
  code: string
  rewards: string
  activeIn: string[]
  expiredIn: string[]
}

/**
 * Merges code reports from several sources. Case-insensitive.
 * active = active somewhere, expired nowhere; uncertain = active in one, expired in another;
 * expired-only codes are dropped. Longest rewards text wins. Order: active, then uncertain.
 */
export function mergeCodes(reports: CodeReport[], now: string): Code[] {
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
    for (const c of r.active) {
      const a = get(c.code)
      if (!a.activeIn.includes(r.source)) a.activeIn.push(r.source)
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
      lastSeen: now
    })
  }
  return [...out.filter((c) => c.status === 'active'), ...out.filter((c) => c.status === 'uncertain')]
}
