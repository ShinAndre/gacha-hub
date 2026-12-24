import { z } from 'zod'
import { addUp, type CostItem, type CostPart } from '../../../shared/costs'

const EXCEL =
  'https://raw.githubusercontent.com/ArknightsAssets/ArknightsGamedata/master/en/gamedata/excel/'
/** The files of the game, which have an operator from the first day. The first is over 20 MB. */
export const AK_FILES = {
  characters: `${EXCEL}character_table.json`,
  items: `${EXCEL}item_table.json`,
  modules: `${EXCEL}uniequip_table.json`
}

const Cost = z
  .union([
    z.array(z.object({ id: z.string(), count: z.number() })),
    z.record(z.string(), z.never())
  ])
  .nullable()
  .transform((c) => (Array.isArray(c) ? c : []))
const Operator = z.object({
  phases: z.array(z.object({ evolveCost: Cost })).min(1),
  allSkillLvlup: z.array(z.object({ lvlUpCost: Cost })),
  skills: z.array(z.object({ levelUpCostCond: z.array(z.object({ levelUpCost: Cost })) }))
})
const Items = z.object({
  items: z.record(z.string(), z.object({ name: z.string().nullable() }))
})
const Modules = z.object({
  equipDict: z.record(
    z.string(),
    z.object({
      charId: z.string(),
      uniEquipName: z.string().nullable(),
      itemCost: z.record(z.string(), Cost).nullish()
    })
  )
})

/** One entry of a large file: reading all of it would hold up the window. */
export function entryOf(json: string, key: string): unknown {
  const at = json.indexOf(`"${key}":`)
  if (at < 0) return undefined
  const start = json.indexOf('{', at)
  let depth = 0
  for (let i = start; i < json.length; i++) {
    const c = json[i]
    if (c === '"') {
      // to the end of the text
      for (i++; json[i] !== '"' && i < json.length; i++) if (json[i] === '\\') i++
    } else if (c === '{') depth++
    else if (c === '}' && --depth === 0) return JSON.parse(json.slice(start, i + 1))
  }
  throw new Error(`Arknights: "${key}" that never ends (file cut?)`)
}

/** Costs of an operator but its levels; null when the files do not have it. */
export function parseAkFiles(
  files: Record<keyof typeof AK_FILES, string>,
  id: string,
  /** LMD of the promotions, which are written elsewhere */
  fee: number
): { parts: CostPart[]; free: string[] } | null {
  const entry = entryOf(files.characters, id)
  if (!entry) return null
  const operator = Operator.parse(entry)
  const { items } = Items.parse(JSON.parse(files.items))
  const { equipDict } = Modules.parse(JSON.parse(files.modules))
  const all = (costs: z.infer<typeof Cost>[]): CostItem[] =>
    addUp(
      costs.map((cost) =>
        cost.map(({ id: item, count }) => {
          const name = items[item]?.name
          if (!name) throw new Error(`Arknights: unknown item ${item} (format changed?)`)
          return { name, count }
        })
      )
    )
  const lmd = items['4001']?.name ?? 'LMD'
  const modules = Object.values(equipDict)
    // the first one, which everybody has, is without any
    .filter((m) => m.charId === id && m.itemCost)
    .map((m) => ({
      name: `Module: ${m.uniEquipName ?? 'unnamed'}`,
      items: all(Object.values(m.itemCost ?? {}))
    }))
  const parts = [
    {
      name: 'Promotion',
      items: addUp([
        all(operator.phases.map((p) => p.evolveCost)),
        fee > 0 ? [{ name: lmd, count: fee }] : []
      ])
    },
    { name: 'Skill levels', items: all(operator.allSkillLvlup.map((s) => s.lvlUpCost)) },
    {
      name: 'Mastery of every skill',
      items: all(operator.skills.flatMap((s) => s.levelUpCostCond.map((l) => l.levelUpCost)))
    },
    ...modules
  ]
  return {
    parts: parts.filter((p) => p.items.length > 0),
    free: modules.filter((m) => m.items.length === 0).map((m) => m.name)
  }
}
