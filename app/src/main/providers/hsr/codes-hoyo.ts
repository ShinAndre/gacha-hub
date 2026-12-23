import { fetchJson } from '../../http'
import { CodeReportSchema } from '../../../shared/schemas'
import type { CodeReport } from '../../../shared/codes'
import type { GameId } from '../../../shared/types'
import type { Provider } from '../types'

const SOURCE_NAME = 'hoyo-codes'

const KNOWN_STATUS = ['OK', 'NOT_OK']

/** Some come as "Polychrome*60;Denny*6,666". */
const tidyRewards = (s: string): string =>
  s
    .trim()
    .replace(/\s*\*\s*(?=\d)/g, ' x')
    .replace(/\s*;\s*/g, ', ')

/** hoyo-codes JSON -> CodeReport. status "OK" = active, anything else = expired, as long as a known one appears. */
export function parseHoyoCodes(json: unknown): CodeReport {
  const list = (json as { codes?: unknown } | null)?.codes
  if (!Array.isArray(list))
    throw new Error('hoyo-codes: response without a "codes" list (format changed?)')
  const report: CodeReport = { source: SOURCE_NAME, active: [], expired: [] }
  let known = false
  for (const item of list) {
    const o = item as { code?: unknown; status?: unknown; rewards?: unknown }
    if (typeof o?.code !== 'string' || !o.code.trim()) continue
    if (typeof o.status !== 'string')
      throw new Error(`hoyo-codes: status ${String(o.status)} (format changed?)`)
    known ||= KNOWN_STATUS.includes(o.status)
    const code = o.code.trim()
    if (o.status === 'OK')
      report.active.push({
        code,
        rewards: typeof o.rewards === 'string' ? tidyRewards(o.rewards) : ''
      })
    else report.expired.push(code)
  }
  if (list.length > 0 && report.active.length + report.expired.length === 0)
    throw new Error('hoyo-codes: no valid code in the response (format changed?)')
  if (list.length > 0 && !known)
    throw new Error('hoyo-codes: no known status in the response (format changed?)')
  return report
}

/** `key`: the game as the source calls it. */
export function hoyoCodes(game: GameId, key: string): Provider<CodeReport> {
  const sourceUrl = `https://hoyo-codes.seria.moe/codes?game=${key}`
  return {
    id: `${game}.codes.hoyo`,
    game,
    kind: 'codes',
    label: SOURCE_NAME,
    sourceUrl,
    schema: CodeReportSchema,
    fetch: async () => parseHoyoCodes(await fetchJson<unknown>(sourceUrl))
  }
}

export const hsrCodesHoyo = hoyoCodes('hsr', 'hkrpg')
