import type { StageDetail } from '../../../shared/guides'
import { readStats } from './parse-stages'

type Json = Record<string, unknown>
const isRecord = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)
const record = (v: unknown): Json => (isRecord(v) ? v : {})
const list = (v: unknown): Json[] => (Array.isArray(v) ? v.filter(isRecord) : [])
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

/** See StageDetail.map. */
function tileMark(tile: Json): string {
  const key = String(tile.tileKey ?? '')
  if (/^tile_(?:fly)start$/.test(key)) return 'F'
  if (/start$/.test(key) || /^tile_telout$/.test(key)) return 'S'
  if (/^tile_end$/.test(key)) return 'E'
  if (/hole$|^tile_empty$/.test(key)) return key === 'tile_empty' ? 'X' : 'O'
  if (key === 'tile_forbidden') return 'X'
  const open = tile.buildableType !== 'NONE'
  if (tile.heightType === 'HIGHLAND' || tile.heightType === 1) return open ? 'h' : 'H'
  return open ? 'l' : 'L'
}

/** Rows of numbers of tiles, from the top: a list of lists, or in older files one list with its size. */
function readRows(map: unknown): unknown[][] {
  if (Array.isArray(map)) return map.filter(Array.isArray)
  const { column_size: width, matrix_data: all } = record(map)
  if (!Array.isArray(all) || !num(width)) return []
  return Array.from({ length: Math.floor(all.length / num(width)) }, (_, r) =>
    all.slice(r * num(width), (r + 1) * num(width))
  )
}

/** Level file of a stage -> its map, its limits and how many enemies of each kind come. Throws when it is not one. */
export function parseLevel(raw: unknown): StageDetail {
  const level = record(raw)
  const options = record(level.options)
  const mapData = record(level.mapData)
  const tiles = list(mapData.tiles)
  const rows = readRows(mapData.map)
  const map = rows.map((row) => row.map((i) => tileMark(record(tiles[num(i)]))).join(''))
  const counts = new Map<string, number>()
  for (const wave of list(level.waves))
    for (const fragment of list(wave.fragments))
      for (const a of list(fragment.actions)) {
        if (a.actionType !== 'SPAWN' && a.actionType !== 0) continue
        const id = String(a.key ?? '')
        // only under a condition, or one of several at random
        const sure = !a.hiddenGroup && !a.randomSpawnGroupKey
        counts.set(id, (counts.get(id) ?? 0) + (sure ? num(a.count) : 0))
      }
  const enemies = list(level.enemyDbRefs).flatMap((ref) => {
    const count = counts.get(String(ref.id ?? ''))
    if (count === undefined) return []
    const changes = record(ref.overwrittenData)
    // a unit made for this stage only says which one it is made from
    const from = record(changes.prefabKey)
    const id = String((ref.useDb === false && from.m_value) || ref.id)
    const stats = readStats(changes)
    return [
      { id, level: num(ref.level), count, ...(Object.keys(stats).length > 0 ? { stats } : {}) }
    ]
  })
  if (!level.mapData && !level.waves)
    throw new Error('Arknights: this is not a level file (format changed?)')
  // special modes may have no fixed map
  const whole = map.length > 0 && map.every((row) => row.length === map[0].length)
  return {
    enemies,
    limit: num(options.characterLimit),
    life: num(options.maxLifePoint),
    dp: num(options.initialCost),
    map: whole ? map : []
  }
}
