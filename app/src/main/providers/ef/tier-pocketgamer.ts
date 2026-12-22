import * as cheerio from 'cheerio'
import { fetchText } from '../../http'
import { TierListSchema } from '../../../shared/schemas'
import type { TierList } from '../../../shared/types'
import { readPageDate, requireEntries } from '../page-date'
import { MISSING_NAME, requireNames, requireTier } from '../tier-label'
import type { Provider } from '../types'

const SOURCE_URL = 'https://www.pocketgamer.com/arknights-endfield/tier-list/'
const MIN_ENTRIES = 28

const clean = (s: string): string => s.replace(/\s+/g, ' ').trim()

/** Words of the file names that are not part of a character's name, with the misspellings seen on the page. */
const FILE_WORDS = new Set(['pg', 'na', 'ch', 'arknights', 'arkights', 'endfield', 'enfield', 'tier', 'list', 'image'])

/** ".../pg-arknights-endfield-ch-last-rite_jpg_160.jpg" -> "Last Rite". A name made only of other words stays whole. */
export function nameFromFile(src: string): string {
  const file = src.replace(/[?#].*$/, '').split('/').pop() ?? ''
  const base = file.replace(/\.\w+$/, '').replace(/_(jpe?g|png|webp)_\d+$/i, '')
  const words = base.split(/[-_]/).filter((w) => w && !FILE_WORDS.has(w.toLowerCase()))
  return words.map((w) => w[0].toUpperCase() + w.slice(1)).join(' ') || base
}

/**
 * PocketGamer Endfield tier list page -> TierList: the table "Tier | DPS | Sub-DPS | Support | Tank", one mode per
 * column. The characters are pictures, mostly without alt text, so the names come from the file names; one that is
 * no known character stays in the list under that name. Throws with fewer than 28 entries, or when a tier
 * or a column cannot be read, so the old cache is kept.
 */
export function parseEfPocketgamerTier(html: string): TierList {
  const $ = cheerio.load(html)
  const table = $('table')
    .toArray()
    .find((t) => /^Tier .*\bDPS\b/.test($(t).find('tr').first().children().toArray().map((c) => clean($(c).text())).join(' ')))
  const [head, ...rows] = table ? $(table).find('tr').toArray() : []
  const modes: TierList['modes'] = $(head)
    .children()
    .toArray()
    .slice(1)
    .map((c) => ({ mode: clean($(c).text()), tiers: [], entries: [] }))
  for (const row of rows) {
    const cells = $(row).children()
    for (const [i, cell] of cells.toArray().slice(1).entries()) {
      const names = $(cell)
        .find('img')
        .toArray()
        .map((img) => {
          const address = [$(img).attr('data-src'), $(img).attr('src')].find((a) => a?.trim() && !a.startsWith('data:'))
          return nameFromFile(address ?? '') || MISSING_NAME
        })
      if (names.length === 0) continue
      const tier = requireTier('PocketGamer', clean(cells.first().text()))
      const mode = modes[i]
      if (!mode?.mode) throw new Error(`PocketGamer: column ${i + 2} has characters but no header (layout changed?)`)
      if (!mode.tiers.includes(tier)) mode.tiers.push(tier)
      mode.entries.push(...names.map((sourceName) => ({ characterId: null, sourceName, tier })))
    }
  }
  requireEntries('PocketGamer', modes.reduce((n, m) => n + m.entries.length, 0), MIN_ENTRIES)
  requireNames('PocketGamer', modes)
  const empty = modes.find((m) => m.entries.length === 0)
  if (empty) throw new Error(`PocketGamer: no characters in the column "${empty.mode}" (layout changed?)`)
  const sourceUpdated = readPageDate(html)
  const version = /Updated on[^.]{0,60}?Version:\s*(\d+(?:\.\d+)+)/i.exec(clean($('body').text()))?.[1]
  return {
    source: 'PocketGamer',
    sourceUrl: SOURCE_URL,
    modes,
    ...(sourceUpdated ? { sourceUpdated } : {}),
    ...(version ? { version } : {})
  }
}

export const efTierPocketgamer: Provider<TierList> = {
  id: 'ef.tier.pocketgamer',
  game: 'ef',
  kind: 'tier',
  label: 'PocketGamer',
  sourceUrl: SOURCE_URL,
  schema: TierListSchema,
  fetch: async () => parseEfPocketgamerTier(await fetchText(SOURCE_URL))
}
