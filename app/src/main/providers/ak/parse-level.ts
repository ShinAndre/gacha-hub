import type { StageDetail, StageRoute } from '../../../shared/guides'
import { readStats } from './parse-stages'
import { findWay, type Point } from './routes'

type Json = Record<string, unknown>
const isRecord = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)
const record = (v: unknown): Json => (isRecord(v) ? v : {})
const list = (v: unknown): Json[] => (Array.isArray(v) ? v.filter(isRecord) : [])
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

const isSpawn = (a: Json): boolean => a.actionType === 'SPAWN' || a.actionType === 0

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

const canWalk = (tile: Json): boolean =>
  // words in the files of today, numbers in older ones
  !['FLY_ONLY', 'NONE', 0, 2].includes(tile.passableMask as string | number)

/** The ways of the enemies, each one once. */
function readRoutes(level: Json, rows: unknown[][], tiles: Json[]): StageRoute[] {
  const walkable = rows.map((row) => row.map((i) => canWalk(record(tiles[num(i)]))))
  // the game counts rows from the bottom
  const point = (v: unknown): Point => [num(record(v).col), rows.length - 1 - num(record(v).row)]
  const all = Array.isArray(level.routes) ? level.routes : []
  const found = new Map<string, StageRoute>()
  for (const wave of list(level.waves))
    for (const fragment of list(wave.fragments))
      for (const a of list(fragment.actions)) {
        const route = record(all[num(a.routeIndex)])
        if (!isSpawn(a) || !route.startPosition || !route.endPosition) continue
        const flying = route.motionMode === 'FLY' || route.motionMode === 1
        const parts: Point[][] = [[point(route.startPosition)]]
        const goTo = (to: Point): void => {
          const part = parts[parts.length - 1]
          part.push(...findWay(walkable, part[part.length - 1], to, flying))
        }
        for (const c of list(route.checkpoints)) {
          if (c.type === 'MOVE' || c.type === 0) goTo(point(c.position))
          else if (c.type === 'APPEAR_AT_POS' || c.type === 6) parts.push([point(c.position)])
        }
        goTo(point(route.endPosition))
        const key = JSON.stringify([flying, parts])
        const known = found.get(key) ?? { parts, ...(flying ? { flying } : {}), enemies: [] }
        const id = String(a.key ?? '')
        if (!known.enemies.includes(id)) known.enemies.push(id)
        found.set(key, known)
      }
  return [...found.values()].filter((r) => r.parts.some((p) => p.length > 1))
}

/** When each kind of enemy first comes, by how many came before. Enemies that only may come are not counted. */
function readArrivals(level: Json): { id: string; after: number }[] {
  const found = new Map<string, number>()
  let before = 0
  for (const wave of list(level.waves))
    for (const fragment of list(wave.fragments)) {
      const spawns = list(fragment.actions).filter(
        (a) => isSpawn(a) && !a.hiddenGroup && !a.randomSpawnGroupKey && num(a.count) > 0
      )
      /** of one group, those already on the field at a moment of the fragment */
      const come = (a: Json, time: number): number => {
        const since = time - num(a.preDelay)
        if (since <= 0) return 0
        const gap = num(a.interval)
        return Math.min(num(a.count), gap > 0 ? Math.ceil(since / gap) : num(a.count))
      }
      for (const a of [...spawns].sort((x, y) => num(x.preDelay) - num(y.preDelay))) {
        const id = String(a.key ?? '')
        if (found.has(id)) continue
        found.set(
          id,
          spawns.reduce((n, s) => n + (s === a ? 0 : come(s, num(a.preDelay))), before)
        )
      }
      before += spawns.reduce((n, a) => n + num(a.count), 0)
    }
  return [...found].map(([id, after]) => ({ id, after }))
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
        if (!isSpawn(a)) continue
        const id = String(a.key ?? '')
        // only under a condition, or one of several at random
        const sure = !a.hiddenGroup && !a.randomSpawnGroupKey
        counts.set(id, (counts.get(id) ?? 0) + (sure ? num(a.count) : 0))
      }
  /** a unit made for this stage -> the one it is made from */
  const madeFrom = new Map<string, string>()
  const rename = (r: StageRoute): StageRoute => ({
    ...r,
    enemies: [...new Set(r.enemies.map((e) => madeFrom.get(e) ?? e))]
  })
  const enemies = list(level.enemyDbRefs).flatMap((ref) => {
    const count = counts.get(String(ref.id ?? ''))
    if (count === undefined) return []
    const changes = record(ref.overwrittenData)
    // a unit made for this stage only says which one it is made from
    const from = record(changes.prefabKey)
    const id = String((ref.useDb === false && from.m_value) || ref.id)
    madeFrom.set(String(ref.id), id)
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
    map: whole ? map : [],
    routes: whole ? readRoutes(level, rows, tiles).map(rename) : [],
    arrivals: readArrivals(level).map((a) => ({ ...a, id: madeFrom.get(a.id) ?? a.id }))
  }
}
