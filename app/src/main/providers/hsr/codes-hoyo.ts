import { fetchJson } from '../../http'
import { CodeReportSchema } from '../../../shared/schemas'
import type { CodeReport } from '../../../shared/codes'
import type { Provider } from '../types'

const SOURCE_URL = 'https://hoyo-codes.seria.moe/codes?game=hkrpg'
const SOURCE_NAME = 'hoyo-codes'

const KNOWN_STATUS = ['OK', 'NOT_OK']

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
      report.active.push({ code, rewards: typeof o.rewards === 'string' ? o.rewards.trim() : '' })
    else report.expired.push(code)
  }
  if (list.length > 0 && report.active.length + report.expired.length === 0)
    throw new Error('hoyo-codes: no valid code in the response (format changed?)')
  if (list.length > 0 && !known)
    throw new Error('hoyo-codes: no known status in the response (format changed?)')
  return report
}

export const hsrCodesHoyo: Provider<CodeReport> = {
  id: 'hsr.codes.hoyo',
  game: 'hsr',
  kind: 'codes',
  label: 'hoyo-codes',
  sourceUrl: SOURCE_URL,
  schema: CodeReportSchema,
  async fetch() {
    return parseHoyoCodes(await fetchJson<unknown>(SOURCE_URL))
  }
}
