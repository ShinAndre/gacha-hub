import { fetchJson } from '../../http'
import { CodeReportSchema } from '../../../shared/schemas'
import type { CodeReport } from '../../../shared/codes'
import type { Provider } from '../types'

const SOURCE_URL = 'https://hoyo-codes.seria.moe/codes?game=hkrpg'
const SOURCE_NAME = 'hoyo-codes'

/** hoyo-codes JSON -> CodeReport. status "OK" = active, anything else = expired. */
export function parseHoyoCodes(json: unknown): CodeReport {
  const list = (json as { codes?: unknown } | null)?.codes
  if (!Array.isArray(list)) throw new Error('hoyo-codes: risposta senza elenco "codes" (formato cambiato?)')
  const report: CodeReport = { source: SOURCE_NAME, active: [], expired: [] }
  for (const item of list) {
    const o = item as { code?: unknown; status?: unknown; rewards?: unknown }
    if (typeof o?.code !== 'string' || !o.code.trim()) continue
    const code = o.code.trim()
    if (o.status === 'OK') report.active.push({ code, rewards: typeof o.rewards === 'string' ? o.rewards.trim() : '' })
    else report.expired.push(code)
  }
  if (list.length > 0 && report.active.length + report.expired.length === 0)
    throw new Error('hoyo-codes: nessun codice valido nella risposta (formato cambiato?)')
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
