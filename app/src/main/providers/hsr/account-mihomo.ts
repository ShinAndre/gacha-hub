import { SRH } from './characters'
import type { Showcase, ShowcaseCharacter, Stat } from '../../../shared/types'

export const mihomoUrl = (uid: string): string =>
  `https://api.mihomo.me/sr_info_parsed/${uid}?lang=en`

interface RawStat {
  field?: string
  name?: string
  value?: number
  display?: string
  percent?: boolean
}

const res = (p: unknown): string => (typeof p === 'string' && p ? `${SRH}${p}` : '')
const num = (v: unknown): number => (typeof v === 'number' ? v : 0)
const str = (v: unknown, what: string): string => {
  if (typeof v !== 'string') throw new Error(`Mihomo: missing field "${what}" (format changed?)`)
  return v
}
const arr = (v: unknown): Record<string, unknown>[] =>
  Array.isArray(v) ? (v as Record<string, unknown>[]) : []

const stat = (s: RawStat): Stat => ({
  field: String(s.field ?? ''),
  name: String(s.name ?? ''),
  display: String(s.display ?? ''),
  ...(typeof s.value === 'number' && { value: s.value })
})

/** Same truncation the game uses: 13.748% -> "13.7%", 3450.6 -> "3450". */
function fmt(value: number, percent: boolean): string {
  if (percent) return `${(Math.floor(value * 1000 + 1e-6) / 10).toFixed(1)}%`
  return String(Math.floor(value + 1e-6))
}

function finalStats(c: Record<string, unknown>): Stat[] {
  const sums = new Map<string, { name: string; value: number; percent: boolean }>()
  for (const s of [...arr(c.attributes), ...arr(c.additions)] as RawStat[]) {
    if (!s.field) continue
    const cur = sums.get(s.field)
    if (cur) cur.value += num(s.value)
    else
      sums.set(s.field, {
        name: String(s.name ?? s.field),
        value: num(s.value),
        percent: !!s.percent
      })
  }
  return [...sums].map(([field, v]) => ({ field, name: v.name, display: fmt(v.value, v.percent) }))
}

function parseCharacter(c: Record<string, unknown>): ShowcaseCharacter {
  const el = (c.element ?? {}) as Record<string, unknown>
  const path = (c.path ?? {}) as Record<string, unknown>
  const lc = c.light_cone as Record<string, unknown> | null | undefined
  const sets = new Map<string, number>()
  for (const s of arr(c.relic_sets)) {
    const name = String(s.name ?? '')
    sets.set(name, Math.max(sets.get(name) ?? 0, num(s.num)))
  }
  return {
    id: String(str(c.id, 'id')),
    name: str(c.name, 'name'),
    level: num(c.level),
    rank: num(c.rank),
    element: { name: String(el.name ?? ''), color: String(el.color ?? '') },
    path: String(path.name ?? ''),
    icon: res(c.icon),
    preview: res(c.preview),
    portrait: res(c.portrait),
    lightCone: lc
      ? {
          name: String(lc.name ?? ''),
          level: num(lc.level),
          rank: num(lc.rank),
          icon: res(lc.icon),
          ...(typeof lc.promotion === 'number' && { ascension: lc.promotion })
        }
      : null,
    ...(typeof c.promotion === 'number' && { ascension: c.promotion }),
    ...(Array.isArray(c.skill_trees) && {
      traces: Object.fromEntries(arr(c.skill_trees).map((t) => [String(t.id), num(t.level)]))
    }),
    relics: arr(c.relics).map((r) => ({
      name: String(r.name ?? ''),
      level: num(r.level),
      icon: res(r.icon),
      main: stat((r.main_affix ?? {}) as RawStat),
      subs: arr(r.sub_affix).map((s) => stat(s as RawStat))
    })),
    sets: [...sets].map(([name, num]) => ({ name, num })),
    finalStats: finalStats(c),
    skills: arr(c.skills)
      .filter((s) => num(s.max_level) > 1)
      .map((s) => ({ name: String(s.name ?? ''), level: num(s.level), max: num(s.max_level) }))
  }
}

/** Mihomo sr_info_parsed -> Showcase. Throws if player/characters are missing. */
export function parseMihomo(json: unknown, uid: string): Showcase {
  const o = json as { player?: Record<string, unknown>; characters?: unknown } | null
  if (!o?.player || !Array.isArray(o.characters))
    throw new Error('Mihomo: response without "player" or "characters" (format changed?)')
  return {
    game: 'hsr',
    uid,
    nickname: str(o.player.nickname, 'player.nickname'),
    level: num(o.player.level),
    characters: (o.characters as Record<string, unknown>[]).map(parseCharacter)
  }
}

/** Union of manual ids and showcase character ids, no duplicates. */
export function mergeOwned(manual: string[], showcase: Showcase | null): string[] {
  return [...new Set([...manual, ...(showcase?.characters.map((c) => c.id) ?? [])])]
}
