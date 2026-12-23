import * as cheerio from 'cheerio'
import { fetchText } from '../../http'
import { TierListSchema } from '../../../shared/schemas'
import type { TierList } from '../../../shared/types'
import { charactersIn, type KnownNames } from '../known-names'
import { readPageDate, requireEntries } from '../page-date'
import {
  distinctNames,
  isTier,
  MISSING_NAME,
  orderTiers,
  requireEmptyTier,
  requireNames,
  requireTier,
  requireWholeTable
} from '../tier-label'
import type { Provider } from '../types'

const SOURCE_URL = 'https://www.pocketgamer.com/arknights-endfield/tier-list/'
/** About 75% of the 36 different names of December 2026. */
const MIN_ENTRIES = 27
/** Columns the page always had; others may come and go. */
const ROLES = ['DPS', 'Sub-DPS', 'Support', 'Tank']
/** A picture used this often that names no known character stands for characters without a picture yet. */
const PLACEHOLDER_USES = 3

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
 * no known character stays in the list under that name. Throws with fewer than 27 names, or when a tier
 * or one of the four roles cannot be read, so the old cache is kept.
 */
export function parseEfPocketgamerTier(html: string, known?: KnownNames): TierList {
  const $ = cheerio.load(html, { sourceCodeLocationInfo: true })
  const table = $('table')
    .toArray()
    .find((t) => /^Tier .*\bDPS\b/.test($(t).find('tr').first().children().toArray().map((c) => clean($(c).text())).join(' ')))
  requireWholeTable('PocketGamer', table)
  const [head, ...rows] = table ? $(table).find('tr').toArray() : []
  const columns: TierList['modes'] = $(head)
    .children()
    .toArray()
    .slice(1)
    .map((c) => ({ mode: clean($(c).text()), tiers: [], entries: [] }))
  for (const row of rows) {
    const cells = $(row).children()
    const label = clean(cells.first().text())
    if ($(row).find('img').length === 0) {
      if (isTier(label)) requireEmptyTier('PocketGamer', label, cells.slice(1).text())
      continue
    }
    for (const [i, cell] of cells.toArray().slice(1).entries()) {
      const names = $(cell)
        .find('img')
        .toArray()
        .map((img) => {
          const address = [$(img).attr('data-src'), $(img).attr('src')].find((a) => a?.trim() && !a.startsWith('data:'))
          return nameFromFile(address ?? '') || MISSING_NAME
        })
      if (names.length === 0) continue
      const tier = requireTier('PocketGamer', label)
      const mode = columns[i]
      if (!mode?.mode) throw new Error(`PocketGamer: column ${i + 2} has characters but no header (layout changed?)`)
      if (!mode.tiers.includes(tier)) mode.tiers.push(tier)
      mode.entries.push(...names.map((sourceName) => ({ characterId: null, sourceName, tier })))
    }
  }
  const entries = columns.flatMap((m) => m.entries)
  const uses = Map.groupBy(entries, (e) => e.sourceName)
  for (const [name, same] of uses)
    if (same.length >= PLACEHOLDER_USES && !(known && charactersIn(name, known).size > 0))
      for (const e of same) e.sourceName = MISSING_NAME
  requireNames('PocketGamer', columns)
  const modes = orderTiers('ef', 'PocketGamer', columns.filter((m) => m.entries.length > 0))
  requireEntries('PocketGamer', distinctNames(modes.flatMap((m) => m.entries)), MIN_ENTRIES)
  const missing = ROLES.find((role) => !modes.some((m) => m.mode === role))
  if (missing) throw new Error(`PocketGamer: no characters in the column "${missing}" (layout changed?)`)
  for (const { mode, entries } of columns)
    if (entries.length === 0) console.warn(`PocketGamer: column "${mode}" of the tier list skipped, it has no characters`)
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
  fetch: async (known) => parseEfPocketgamerTier(await fetchText(SOURCE_URL), known)
}
