import type { CheerioAPI } from 'cheerio'
import type { AnyNode } from 'domhandler'
import type { CostItem, CostPart, Costs } from '../../../shared/costs'
import { loadPage } from '../load-page'
import { clean } from '../tier-label'
import { costPart, toCount } from './tables'

const FILES = 'https://raw.githubusercontent.com/Arikatsu/WutheringWaves_Data/HEAD/BinData'
/** Taken from the game: what each level asks, and what the potions give. */
export const WW_FILES = {
  levels: `${FILES}/role_level/rolelevelconsume.json`,
  potions: `${FILES}/role/roleexpitem.json`
}
export const WW_DATA = 'https://github.com/Arikatsu/WutheringWaves_Data'

const MAX_LEVEL = 90
/** Shell Credits for each point of EXP: 853,300 for the 2,438,000 up to level 90. */
const CREDITS_PER_EXP = 0.35
/** The best one; smaller ones do as well. */
const POTION = 'Premium Resonance Potion'

/** What every resonator takes, whoever it is: an amount that is not among these was written badly. */
const RANKS = [
  [4, 5_000],
  [3, 4, 4, 10_000],
  [6, 8, 8, 15_000],
  [9, 12, 4, 20_000],
  [12, 16, 8, 40_000],
  [16, 20, 4, 80_000]
]
/** Rover raises with one thing of each boss, and not with several. */
const ROVER_RANKS = RANKS.map((r) => (r.length === 4 ? [1, ...r.slice(1)] : r))
const FORTES: { name: string; title: RegExp; counts: number[] }[] = [
  {
    name: 'The five skills',
    title: /^Main Nodes/i,
    counts: [25, 25, 40, 55, 25, 25, 25, 45, 20, 1_400_000]
  },
  { name: 'Stat bonuses, first row', title: /^Stat Bonus 1/i, counts: [12, 12, 200_000] },
  { name: 'Stat bonuses, second row', title: /^Stat Bonus 2/i, counts: [12, 12, 4, 400_000] },
  { name: 'Inherent Skill 1', title: /^Inherent Skill 1/i, counts: [3, 3, 1, 10_000] },
  { name: 'Inherent Skill 2', title: /^Inherent Skill 2/i, counts: [3, 3, 1, 20_000] }
]

/** "Shell Credit x5,000", one thing to a box. Its pictures cannot be downloaded. */
const itemsIn = ($: CheerioAPI, cell: AnyNode): CostItem[] =>
  $(cell)
    .find('div')
    .toArray()
    .flatMap((box) => {
      const text = clean($(box).text())
      if (!text) return []
      const m = /^(.+?) ?x ?([\d,]+)$/.exec(text)
      if (!m) throw new Error(`Game8: "${text}" is no cost (layout changed?)`)
      return [{ name: m[1], count: toCount(m[2]) }]
    })

const same = (items: CostItem[], counts: number[]): boolean =>
  items.length === counts.length && items.every((item, i) => item.count === counts[i])

/** Rows of the table under a title: the first cell and the things of the second. */
function rowsUnder(
  $: CheerioAPI,
  title: RegExp
): { title: string; items: CostItem[] }[] | undefined {
  const table = $('h3, h4')
    .filter((_, h) => title.test(clean($(h).text())))
    .first()
    .nextAll('table')
    .first()
  if (table.length === 0) return undefined
  return table
    .find('tr')
    .slice(1)
    .toArray()
    .flatMap((row) => {
      const [head, cell] = $(row).children('th, td').toArray()
      if (!cell) return []
      return [
        {
          title: clean(
            $(head)
              .html()
              ?.replace(/<[^>]+>/g, ' ')
          ),
          items: itemsIn($, cell)
        }
      ]
    })
}

/** Page of the builds of a resonator at Game8. Empty: it does not have the materials, as for one to come. */
export function parseWwCosts(html: string): CostPart[] {
  const $ = loadPage(html)
  const ranks = rowsUnder($, /^Ascension Materials Per Rank$/i)
  const fortes = rowsUnder($, /^Total Forte Materials$/i)
  if (!ranks && !fortes) return []
  if (!ranks || !fortes)
    throw new Error('Game8: some of the materials are missing (layout changed?)')
  const known = [RANKS, ROVER_RANKS].some(
    (all) => ranks.length === all.length && all.every((counts, i) => same(ranks[i].items, counts))
  )
  if (!known) throw new Error('Game8: other amounts for the ranks (has the game changed?)')
  const skills = FORTES.map(({ name, title, counts }) => {
    const items = fortes.find((r) => title.test(r.title))?.items ?? []
    if (!same(items, counts))
      throw new Error(`Game8: other amounts for "${name}" (has the game changed?)`)
    return costPart(name, items)
  })
  const ascension = ranks.map((r) => r.items).flat()
  const total = new Map<string, CostItem>()
  for (const item of ascension) {
    const before = total.get(item.name)
    if (before) before.count += item.count
    else total.set(item.name, { ...item })
  }
  return [costPart('Ascension', [...total.values()]), ...skills]
}

const records = (json: string): Record<string, unknown>[] => {
  const list: unknown = JSON.parse(json)
  if (!Array.isArray(list)) throw new Error('WutheringWaves_Data: no list (format changed?)')
  return list as Record<string, unknown>[]
}

/** What the levels up to the highest take, from the files of the game. */
export function parseWwLevels(levels: string, potions: string): CostPart {
  const all = records(levels)
  const group = all[0]?.ConsumeGroupId
  const steps = all.filter(
    (l) => l.ConsumeGroupId === group && Number(l.Level) > 1 && Number(l.Level) <= MAX_LEVEL
  )
  const exp = steps.reduce((sum, l) => sum + Number(l.ExpCount), 0)
  const best = Math.max(...records(potions).map((p) => Number(p.BasicExp)))
  if (steps.length !== MAX_LEVEL - 1 || !(exp > 0) || !(best > 0))
    throw new Error('WutheringWaves_Data: no EXP of the levels (format changed?)')
  return costPart('Levels', [
    { name: POTION, count: Math.ceil(exp / best) },
    { name: 'Shell Credit', count: Math.round(exp * CREDITS_PER_EXP) }
  ])
}

export const WW_COSTS: Pick<Costs, 'goal' | 'notes'> = {
  goal: `level ${MAX_LEVEL}, with every skill at level 10, every stat bonus and both Inherent Skills`,
  notes: ['Smaller potions do as well for the levels: only the EXP counts.']
}
