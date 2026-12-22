import * as cheerio from 'cheerio'
import { fetchText } from '../../http'
import { TierListSchema } from '../../../shared/schemas'
import type { TierList } from '../../../shared/types'
import { readGame8Tables, type Game8Table } from '../game8-tier'
import { readPageDate, requireEntries } from '../page-date'
import type { Provider } from '../types'

const SOURCE_URL = 'https://game8.co/games/Zenless-Zone-Zero/archives/435685'
const MIN_OVERALL = 40

const table = (header: RegExp, mode: string): Game8Table => ({ header, mode, nameFromAlt: (alt) => alt })
const TABLES = [
  table(/^Tier Agents$/, 'Overall'),
  table(/^Tier DPS Agents$/, 'DPS'),
  table(/^Tier Stun Agents$/, 'Stun'),
  table(/^Tier Supporter Agents$/, 'Supporter')
]

/** Game8 ZZZ tier list page -> TierList. Throws with fewer than 40 agents in Overall, so the old cache is kept. */
export function parseZzzGame8Tier(html: string): TierList {
  const modes = readGame8Tables(html, TABLES)
  requireEntries('Game8', modes.find((m) => m.mode === 'Overall')?.entries.length ?? 0, MIN_OVERALL)
  const $ = cheerio.load(html)
  const sourceUpdated = readPageDate(html)
  const version =
    /^\s*(\d+\.\d+)\b/.exec($('title').first().text())?.[1] ?? /Version (\d+\.\d+)/.exec($('h2').text())?.[1]
  return {
    source: 'Game8',
    sourceUrl: SOURCE_URL,
    modes,
    ...(sourceUpdated ? { sourceUpdated } : {}),
    ...(version ? { version } : {})
  }
}

export const zzzTierGame8: Provider<TierList> = {
  id: 'zzz.tier.game8',
  game: 'zzz',
  kind: 'tier',
  label: 'Game8',
  sourceUrl: SOURCE_URL,
  schema: TierListSchema,
  fetch: async () => parseZzzGame8Tier(await fetchText(SOURCE_URL))
}
