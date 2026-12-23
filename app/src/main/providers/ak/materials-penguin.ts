import type { MaterialGuide, MaterialStage } from '../../../shared/guides'
import { MaterialGuideSchema } from '../../../shared/schemas'
import { fetchJson } from '../../http'
import type { Provider } from '../types'

const API = 'https://penguin-stats.io/PenguinStats/api/v2'
const SOURCE_NAME = 'Penguin Statistics'
/** Fewer reported runs say too little. */
export const MIN_RUNS = 100
const SHOWN = 4
const TYPES = ['MATERIAL', 'CHIP']
/** About 75% of December 2026. */
const MIN_ITEMS = 30

type Json = Record<string, unknown>
const isRecord = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)
const list = (v: unknown): Json[] => (Array.isArray(v) ? v.filter(isRecord) : [])
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

/** Drops players reported, on the global server, in the stages that are open -> the cheapest stages for each material. */
export function parseMaterials(matrix: unknown, stages: unknown, items: unknown): MaterialGuide {
  const stageOf = new Map(list(stages).map((s) => [String(s.stageId), s]))
  const byItem = new Map<string, MaterialStage[]>()
  for (const row of list(isRecord(matrix) ? matrix.matrix : [])) {
    const stage = stageOf.get(String(row.stageId))
    const [runs, sanity] = [num(row.times), num(stage?.apCost)]
    // recruitment and the like have no cost
    if (!stage || runs < MIN_RUNS || sanity <= 0 || sanity > 90 || num(row.quantity) <= 0) continue
    const id = String(row.itemId)
    byItem.set(id, [
      ...(byItem.get(id) ?? []),
      {
        stageId: String(row.stageId).replace(/_(?:perm|rep)$/, ''),
        code: String(stage.code),
        sanity,
        rate: Number((num(row.quantity) / runs).toFixed(4)),
        runs
      }
    ])
  }
  const cost = (s: MaterialStage): number => s.sanity / s.rate
  const found = list(items)
    .filter((i) => TYPES.includes(String(i.itemType)) && byItem.has(String(i.itemId)))
    .sort((a, b) => num(b.rarity) - num(a.rarity) || num(a.sortId) - num(b.sortId))
    .map((i) => ({
      id: String(i.itemId),
      name: String((isRecord(i.name_i18n) && i.name_i18n.en) || i.name),
      tier: num(i.rarity) + 1,
      stages: (byItem.get(String(i.itemId)) ?? [])
        .filter((s) => s.rate > 0)
        .sort((a, b) => cost(a) - cost(b))
        .slice(0, SHOWN)
    }))
    .filter((i) => i.stages.length > 0)
  if (found.length < MIN_ITEMS)
    throw new Error(
      `${SOURCE_NAME}: ${found.length} materials, expected at least ${MIN_ITEMS} (format changed?)`
    )
  return { source: SOURCE_NAME, items: found }
}

export const akMaterials: Provider<MaterialGuide> = {
  id: 'ak.materials.penguin',
  game: 'ak',
  kind: 'materials',
  label: SOURCE_NAME,
  sourceUrl: `${API}/result/matrix?server=US&show_closed_zones=false`,
  schema: MaterialGuideSchema,
  fetch: async () =>
    parseMaterials(
      await fetchJson(`${API}/result/matrix?server=US&show_closed_zones=false`),
      await fetchJson(`${API}/stages?server=US`),
      await fetchJson(`${API}/items`)
    )
}
