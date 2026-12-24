import type { CheerioAPI } from 'cheerio'
import type { CostItem, Costs } from '../../../shared/costs'
import { loadPage } from '../load-page'
import { clean } from '../tier-label'
import { costPart, toCount } from './tables'

/** Things and amounts of a cell of Game8, one to a line: "Denny x2,000". Its pictures cannot be downloaded. */
const itemsIn = ($: CheerioAPI, cell: ReturnType<CheerioAPI>): CostItem[] =>
  cell
    .find('div')
    .toArray()
    .flatMap((line) => {
      const text = clean($(line).text())
      if (!text) return []
      const m = /^(.+?)\s*x\s*([\d,]+)$/.exec(text)
      if (!m) throw new Error(`Game8: "${text}" is no cost (layout changed?)`)
      // some amounts have a word of the name again
      return [{ name: clean($(line).find('a').text()) || m[1], count: toCount(m[2]) }]
    })

/**
 * Every agent takes the same amounts, only of other things. Game8 writes them by hand, and not always alike: `written`
 * is what its 64 pages had in December 2026, `count` what the game asks for. Each of the five skills takes the same,
 * and the page has the total of one of them, but for the passes, counted now for one and now for all.
 */
interface Amount {
  count: number
  written: number[]
}
const PROMOTIONS: Amount[] = [
  { count: 4, written: [4, 2] },
  { count: 32, written: [32] },
  { count: 30, written: [30] },
  { count: 800_000, written: [800_000] }
]
const SKILLS: Amount[] = [
  { count: 25, written: [5] },
  { count: 75, written: [15] },
  { count: 250, written: [50] },
  { count: 5, written: [1, 5] },
  { count: 2_500_000, written: [500_000] }
]
// 5,000 + 12,000 + 28,000 + 60,000 + 100,000 + 200,000 in its own table of the levels
const CORE: Amount[] = [
  { count: 9, written: [9] },
  { count: 60, written: [60] },
  { count: 405_000, written: [400_000, 405_000] }
]

/** Page of an agent at Game8. Empty: it does not have the materials, as for an agent to come. */
export function parseZzzCosts(html: string): Costs['parts'] {
  const $ = loadPage(html)
  const total = (name: string, title: RegExp, amounts: Amount[]): Costs['parts'] => {
    const cell = $('th')
      .filter((_, th) => title.test(clean($(th).text())))
      .first()
      .closest('tr')
      .next('tr')
    if (cell.length === 0) return []
    const items = itemsIn($, cell)
    if (
      items.length !== amounts.length ||
      amounts.some((a, i) => !a.written.includes(items[i].count))
    )
      throw new Error(`Game8: other amounts for "${name}" (has the game changed?)`)
    return [
      costPart(
        name,
        items.map((item, i) => ({ ...item, count: amounts[i].count }))
      )
    ]
  }
  const parts = [
    ...total('Promotions', /^Total Promotion Materials$/i, PROMOTIONS),
    ...total('The five skills', /^Total Skill Upgrade Materials$/i, SKILLS),
    ...total('Core skill', /^Total Core Skill Upgrade Materials$/i, CORE)
  ]
  if (parts.length > 0 && parts.length < 3)
    throw new Error('Game8: some of the materials are missing (layout changed?)')
  return parts
}

/** Article of ONE Esports on the levels: Game8 does not say what they take. */
export function parseZzzLevels(html: string): Costs['parts'][number] {
  const text = clean(loadPage(html)('body').text())
  const m = /level (\d+), the maximum level.{0,200}?\busing ([\d,]+) Senior Investigator Log/i.exec(
    text
  )
  if (!m) throw new Error('ONE Esports: no EXP of the levels (layout changed?)')
  return costPart('Levels', [{ name: 'Senior Investigator Log', count: toCount(m[2]) }])
}
