import { parseSourceDate } from '../../shared/freshness'
import type { CodeReport } from '../../shared/codes'

export type ActiveCode = CodeReport['active'][number]

const DAY_MS = 24 * 3600 * 1000

export const clean = (s: string): string => s.replace(/\s+/g, ' ').trim()

export const isCode = (s: string): boolean => /^(?=.{3})[A-Za-z0-9]+(?:_[A-Za-z0-9]+)*$/.test(s)

/** Last moment of a day given as "31 Dec 2026", "December 31, 2026" or "12/31/2027" (month first), UTC. */
export function endOfDay(text: string): string | undefined {
  const s = clean(text)
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s)
  const dayFirst = /^(\d{1,2}) ([A-Za-z]+) (\d{4})$/.exec(s)
  const iso = us
    ? parseSourceDate(`${us[3]}-${us[1].padStart(2, '0')}-${us[2].padStart(2, '0')}`)
    : parseSourceDate(dayFirst ? `${dayFirst[2]} ${dayFirst[1]}, ${dayFirst[3]}` : s)
  return iso && new Date(Date.parse(iso) + DAY_MS - 1000).toISOString()
}

/** A day without its year ("December 31"): of the years around `near`, the one that puts it closest. */
export function endOfDayNear(day: string, near: string): string | undefined {
  const at = Date.parse(near)
  if (Number.isNaN(at)) return undefined
  const year = new Date(at).getUTCFullYear()
  const far = (iso: string): number => Math.abs(Date.parse(iso) - at)
  return [year - 1, year, year + 1]
    .flatMap((y) => endOfDay(`${clean(day)}, ${y}`) ?? [])
    .sort((a, b) => far(a) - far(b))[0]
}

/** Throws when a page has no active code and does not say so: its layout changed, and the saved copy must stay. */
export function requireCodes(source: string, active: ActiveCode[], saysNone: boolean): void {
  if (active.length === 0 && !saysNone)
    throw new Error(`${source}: no active code found (layout changed?)`)
}

/** "There are currently no active codes", "None confirmed at the moment", "No current active codes". */
export const saysNoCodes = (text: string): boolean =>
  /\b(?:no|not any)\b[^.:]{0,40}\b(?:active|working|available)\b[^.:]{0,40}\b(?:codes?|coupons?)\b|\bnone confirmed\b/i.test(
    text
  )
