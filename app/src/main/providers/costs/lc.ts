import { addUp, type CostItem, type CostPart } from '../../../shared/costs'
import { loadPage } from '../load-page'
import { clean } from '../tier-label'
import { costPart, toCount } from './tables'

/** GachaData: a table with a line for each Uptie of each rarity, and one for each level. */
export const LC_COSTS = 'https://gacha-data.com/limbus-company/costs/'

/** Levels and Upties of an identity: they are the same for everybody of its rarity (1 to 3, written 0, 00 and 000). */
export function parseLcCosts(
  html: string,
  rarity: number
): { goal: string; parts: CostPart[]; notes: string[] } {
  const $ = loadPage(html)
  const rows = $('table tr')
    .toArray()
    .map((tr) =>
      $(tr)
        .children('th, td')
        .toArray()
        .map((c) => clean($(c).text()))
    )
  const heads = rows[0] ?? []
  const cell = (row: string[], head: string): string => row[heads.indexOf(head)] ?? ''
  const steps = rows.filter((r) =>
    new RegExp(`^${'0'.repeat(rarity)} Identity · Uptie \\d$`).test(r[0])
  )
  const top = rows.filter((r) => /^Identity Lv\.\d+$/.test(r[0])).at(-1)
  if (steps.length === 0 || !top)
    throw new Error('GachaData: no costs of the identities (layout changed?)')
  const uptie = steps.at(-1)![0].at(-1)
  return {
    goal: `level ${top[0].replace(/^.*\./, '')}, Uptie ${uptie}`,
    parts: [
      costPart('Levels', [{ name: 'Identity EXP', count: toCount(cell(top, 'EXP (total)')) }]),
      costPart(
        'Uptie',
        addUp(
          steps.map((r) =>
            ['Thread', 'Egoshards'].map((name): CostItem => ({
              name,
              count: toCount(cell(r, name) || '0')
            }))
          )
        ).filter((i) => i.count > 0)
      )
    ],
    notes: [
      'The Egoshards are those of its own Sinner.',
      'Identity Training Tickets give the EXP: IV is worth 3,000.'
    ]
  }
}
