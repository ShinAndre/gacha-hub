import * as cheerio from 'cheerio'
import { fetchText } from '../../http'
import { TierListSchema } from '../../../shared/schemas'
import type { TierEntry, TierList } from '../../../shared/types'
import type { Provider } from '../types'

const SOURCE_URL = 'https://www.prydwen.gg/star-rail/tier-list'
const ROLE_CLASSES = ['dps', 'debuffer', 'support', 'sustain']

/**
 * Prydwen tier list page (public HTML only) -> TierList.
 * The server-rendered page contains the selected mode (the switcher marks it `.selected`).
 * Throws when no entries are found (layout changed) so the old cache is kept.
 */
export function parsePrydwenTier(html: string): TierList {
  const $ = cheerio.load(html)
  const root = $('.custom-tier-list-hsr').first()
  const mode = $('.tier-list-switcher .option.selected h6').first().text().trim() || 'Memory of Chaos'

  const roleLabels: Record<string, string> = {}
  root.find('.custom-tier-header .custom-header').each((_, el) => {
    const cls = ROLE_CLASSES.find((c) => $(el).hasClass(c))
    if (cls) roleLabels[cls] = $(el).text().replace(/\s+/g, ' ').trim()
  })

  const tiers: string[] = []
  const entries: TierEntry[] = []
  root.children('.custom-tier').each((_, row) => {
    const tier = $(row).children('.tier-rating').first().text().replace(/\s+/g, ' ').trim()
    if (!tier) return
    if (!tiers.includes(tier)) tiers.push(tier)
    $(row)
      .find('.custom-tier-burst')
      .each((__, cell) => {
        const cls = ROLE_CLASSES.find((c) => $(cell).hasClass(c))
        const role = cls ? roleLabels[cls] || cls : undefined
        $(cell)
          .find('.avatar-card .avatar > img')
          .each((___, img) => {
            const sourceName = ($(img).attr('alt') ?? '').trim()
            if (!sourceName) return
            const entry: TierEntry = { characterId: null, sourceName, tier }
            const src = $(img).attr('src')
            if (src?.startsWith('https://')) entry.sourceIcon = src
            if (role) entry.role = role
            entries.push(entry)
          })
      })
  })

  if (entries.length === 0) throw new Error('Prydwen: nessuna voce trovata nella tier list (layout cambiato?)')
  return { source: 'Prydwen', sourceUrl: SOURCE_URL, modes: [{ mode, tiers, entries }] }
}

export const hsrTierPrydwen: Provider<TierList> = {
  id: 'hsr.tier.prydwen',
  game: 'hsr',
  kind: 'tier',
  label: 'Prydwen',
  sourceUrl: SOURCE_URL,
  schema: TierListSchema,
  fetch: async () => parsePrydwenTier(await fetchText(SOURCE_URL))
}
