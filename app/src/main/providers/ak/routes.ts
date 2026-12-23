export type Point = [column: number, row: number]

const STEPS: Point[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1]
]

/**
 * Corners of the shortest way between two tiles, without the first one. Enemies that walk go around what is closed and do not
 * cut corners; those that fly, and those with no way through (it opens during the stage), go straight.
 */
export function findWay(walkable: boolean[][], from: Point, to: Point, flying: boolean): Point[] {
  if (from[0] === to[0] && from[1] === to[1]) return []
  if (flying) return [to]
  const open = (x: number, y: number): boolean =>
    walkable[y]?.[x] === true || (x === to[0] && y === to[1])
  const width = walkable[0]?.length ?? 0
  const at = ([x, y]: Point): number => y * width + x
  const cameFrom = new Map<number, Point | null>([[at(from), null]])
  const cost = new Map<number, number>([[at(from), 0]])
  // the maps have about a hundred tiles: a sorted list is enough
  const waiting: Point[] = [from]
  while (waiting.length > 0) {
    waiting.sort((a, b) => (cost.get(at(a)) ?? 0) - (cost.get(at(b)) ?? 0))
    const here = waiting.shift() as Point
    if (at(here) === at(to)) break
    for (const [dx, dy] of STEPS) {
      const [x, y] = [here[0] + dx, here[1] + dy]
      if (!open(x, y) || x < 0 || x >= width) continue
      if (dx && dy && !(open(here[0] + dx, here[1]) && open(here[0], here[1] + dy))) continue
      const next = (cost.get(at(here)) ?? 0) + (dx && dy ? Math.SQRT2 : 1)
      const key = y * width + x
      if (next >= (cost.get(key) ?? Infinity)) continue
      cost.set(key, next)
      cameFrom.set(key, here)
      waiting.push([x, y])
    }
  }
  if (!cameFrom.has(at(to))) return [to]
  const way: Point[] = []
  for (let p: Point | null | undefined = to; p; p = cameFrom.get(at(p))) way.unshift(p)
  // only where it turns
  return way.filter((p, i) => {
    if (i === 0) return false
    const [before, after] = [way[i - 1], way[i + 1]]
    return !after || after[0] - p[0] !== p[0] - before[0] || after[1] - p[1] !== p[1] - before[1]
  })
}
