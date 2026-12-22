import * as cheerio from 'cheerio'
import { GAME_DATA } from '../../../shared/game-data'
import type { TierList } from '../../../shared/types'
import { requireEntries } from '../page-date'

/** Classes by their names in the game, in its order: the modes of both lists, which are compared mode by mode. */
const CLASSES = ['Vanguard', 'Guard', 'Defender', 'Sniper', 'Caster', 'Medic', 'Supporter', 'Specialist'] as const

export interface ClassTableOptions {
  source: 'PocketGamer' | 'Pocket Tactics'
  /** fewest operators of each class and of the whole list, about 75% of what the page had in December 2026 */
  min: Record<(typeof CLASSES)[number] | 'total', number>
  /** text of a cell -> names; without it, a name between every two commas */
  splitNames?: (cell: string) => string[]
}

export const clean = (s: string): string => s.replace(/\s+/g, ' ').trim()

/**
 * Modes of a page with one table "Tier | names" under the heading of each class ("Casters tier list",
 * "Arknights caster tier list"). Throws, so that the old cache is kept, when operators cannot be placed (a row
 * without a known tier, a table without a class) and when a class is missing or clearly shortened.
 */
export function readClassTables(html: string, opts: ClassTableOptions): TierList['modes'] {
  const { source, min, splitNames = (cell) => cell.split(',') } = opts
  const known = GAME_DATA.ak.scales[source]
  const $ = cheerio.load(html)
  const modes = CLASSES.map((mode): TierList['modes'][number] => ({ mode, tiers: [], entries: [] }))
  let current: TierList['modes'][number] | undefined
  let heading = ''
  for (const el of $('h2, h3, table').toArray()) {
    if (el.tagName !== 'table') {
      heading = clean($(el).text())
      const name = /([a-z]+?)s? tier list$/i.exec(heading)?.[1].toLowerCase()
      current = modes.find((m) => m.mode.toLowerCase() === name)
      continue
    }
    const [head = [], ...rows] = $(el)
      .find('tr')
      .toArray()
      .map((row) => $(row).children().toArray().map((c) => clean($(c).text())))
    if (head[0] !== 'Tier') continue
    if (!current) {
      if (/^(Operator|Character)s?$/.test(head[1] ?? ''))
        throw new Error(`${source}: tier table without a class, under "${heading}" (layout changed?)`)
      continue
    }
    for (const [tier = '', cell = '', ...rest] of rows) {
      if (!tier && !cell && !rest.some(Boolean)) continue
      if (!Object.hasOwn(known, tier) || rest.some(Boolean))
        throw new Error(`${source}, ${current.mode}: row "${tier.slice(0, 40)}" is not a known tier (layout changed?)`)
      for (const sourceName of splitNames(cell).map(clean)) {
        if (!sourceName || sourceName === '-') continue
        if (!current.tiers.includes(tier)) current.tiers.push(tier)
        current.entries.push({ characterId: null, sourceName, tier })
      }
    }
  }
  for (const c of CLASSES) requireEntries(`${source}, ${c}`, modes.find((m) => m.mode === c)!.entries.length, min[c])
  requireEntries(source, modes.reduce((n, m) => n + m.entries.length, 0), min.total)
  return modes
}
