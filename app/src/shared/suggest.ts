import type { StageDetail, StageIndex } from './guides'
import type { CardState } from './read-cards'
import type { Character } from './types'

/** What to do next when no shared squad is followed: from the map, the enemies to come and who is in the hand. */

type Tile = [number, number]
export interface Suggestion {
  character: Character
  state: CardState
  at?: Tile
  facing?: string
  why: string
}

const MELEE = ['Vanguard', 'Guard', 'Defender', 'Specialist']
const HITS_AIR = ['Sniper', 'Caster']
/** Enemies before the arrival of somebody special from which it is time to get ready. */
const SOON = 8

const same = (a: Tile, b: Tile): boolean => a[0] === b[0] && a[1] === b[1]
const far = (a: Tile, b: Tile): number => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1])
const towards = (from: Tile, to: Tile): string => {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]]
  if (Math.abs(dx) >= Math.abs(dy)) return dx < 0 ? 'left' : 'right'
  return dy < 0 ? 'up' : 'down'
}

/** The tiles a way passes over, in order. Corners may be far apart and not in line. */
function walked(part: Tile[]): Tile[] {
  const tiles: Tile[] = part.slice(0, 1)
  part.slice(1).forEach((to, i) => {
    const from = part[i]
    const n = Math.max(Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1]))
    for (let k = 1; k <= n; k++)
      tiles.push([
        Math.round(from[0] + ((to[0] - from[0]) * k) / n),
        Math.round(from[1] + ((to[1] - from[1]) * k) / n)
      ])
  })
  return tiles
}

interface Spot {
  at: Tile
  facing: string
}

/** The free tile where most ways on the ground pass, the nearest to the objective, looking at who comes. */
export function blockingSpot(detail: StageDetail, taken: Tile[]): Spot | undefined {
  const ways = detail.routes
    .filter((r) => !r.flying)
    .map((r) => walked(r.parts.at(-1) ?? []))
    .filter((w) => w.length > 1)
  const held = (way: Tile[]): boolean => way.some((t) => taken.some((o) => same(o, t)))
  const spots = new Map<string, { at: Tile; ways: number; open: number; end: number; from: Tile }>()
  for (const way of ways)
    way.forEach((at, i) => {
      if (i === 0 || detail.map[at[1]]?.[at[0]] !== 'l' || taken.some((o) => same(o, at))) return
      const spot = spots.get(String(at)) ?? {
        at,
        ways: 0,
        open: 0,
        end: Infinity,
        from: way[i - 1]
      }
      spot.ways++
      if (!held(way)) spot.open++
      spot.end = Math.min(spot.end, way.length - i)
      spots.set(String(at), spot)
    })
  const [best] = [...spots.values()].sort(
    (a, b) => b.open - a.open || b.ways - a.ways || a.end - b.end
  )
  return best && { at: best.at, facing: towards(best.at, best.from) }
}

/** The free high tile nearest to the ways and to who holds them. */
export function rangedSpot(detail: StageDetail, taken: Tile[]): Spot | undefined {
  const ways = detail.routes.flatMap((r) => walked(r.parts.at(-1) ?? []))
  const held = taken.filter((t) => ways.some((w) => same(w, t)))
  const goals = held.length > 0 ? held : ways.slice(-1)
  let best: { spot: Spot; rate: number } | undefined
  detail.map.forEach((row, y) =>
    [...row].forEach((t, x) => {
      const at: Tile = [x, y]
      if (t !== 'h' || taken.some((o) => same(o, at)) || goals.length === 0) return
      // what an operator reaches: up to three tiles ahead, one to the side
      for (const [facing, dx, dy] of [
        ['left', -1, 0],
        ['right', 1, 0],
        ['up', 0, -1],
        ['down', 0, 1]
      ] as const) {
        const reach = ways.filter((w) => {
          const [ax, ay] = [w[0] - x, w[1] - y]
          const ahead = ax * dx + ay * dy
          return ahead >= 0 && ahead <= 3 && Math.abs(ax * dy + ay * dx) <= 1
        }).length
        const rate = reach - 2 * Math.min(...goals.map((g) => far(g, at)))
        if (reach > 0 && (!best || rate > best.rate)) best = { spot: { at, facing }, rate }
      }
    })
  )
  return best?.spot
}

/** Special enemies on their way: those whose first comes within the next few. */
export function comingSoon(
  detail: StageDetail,
  index: StageIndex,
  kills: number,
  what: 'boss' | 'flying'
): boolean {
  return (detail.arrivals ?? []).some(({ id, after }) => {
    const enemy = index.enemies[id]
    const is = what === 'boss' ? enemy?.kind === 'boss' : enemy?.flying
    return Boolean(is) && after - kills <= SOON && after >= kills - 1
  })
}

export function suggest({
  detail,
  index,
  kills,
  hand,
  out,
  taken
}: {
  /** null while the stage is not known */
  detail: StageDetail | null
  index: StageIndex
  kills: number
  /** from the cheapest */
  hand: { character: Character; state: CardState }[]
  out: Character[]
  taken: Tile[]
}): Suggestion | null {
  if (detail && detail.limit > 0 && out.length >= detail.limit) return null
  const on = (...paths: string[]): number => out.filter((c) => paths.includes(c.path ?? '')).length
  const has = (...paths: string[]): typeof hand =>
    hand.filter((h) => h.state !== 'cooling' && paths.includes(h.character.path ?? ''))
  /** who can be paid now, then the rarest */
  const best = (list: typeof hand): (typeof hand)[number] | undefined =>
    [...list].sort(
      (a, b) =>
        Number(b.state === 'ready') - Number(a.state === 'ready') ||
        b.character.rarity - a.character.rarity
    )[0]
  const goals = detail ? detail.map.join('').split('E').length - 1 : 1
  const air = detail?.enemies.some((e) => index.enemies[e.id]?.flying) ?? false

  const wants: [boolean, () => (typeof hand)[number] | undefined, string][] = [
    [out.length === 0, () => has('Vanguard')[0], 'Cheap, and it brings points'],
    [
      Boolean(detail && comingSoon(detail, index, kills, 'flying')) && on(...HITS_AIR) === 0,
      () => best(has('Sniper')) ?? best(has('Caster')),
      'Flying enemies are coming'
    ],
    [
      on('Defender', 'Guard') < Math.max(1, goals),
      () => best(has('Defender')) ?? best(has('Guard')),
      'Holds the way to the objective'
    ],
    [on('Sniper', 'Caster') === 0, () => best(has(...HITS_AIR)), 'Damage from afar'],
    [on('Medic') === 0, () => best(has('Medic')), 'Nobody heals yet'],
    [
      Boolean(detail && comingSoon(detail, index, kills, 'boss')),
      () => best(has('Guard', 'Sniper', 'Caster')),
      'The boss is coming'
    ],
    [air && on('Sniper') === 0, () => best(has('Sniper')), 'Best against flying enemies'],
    [true, () => best(has('Guard', 'Sniper', 'Caster')), 'More damage'],
    [true, () => best(has('Defender', 'Supporter', 'Medic', 'Specialist')), 'More support']
  ]
  for (const [when, who, why] of wants) {
    const pick = when ? who() : undefined
    if (!pick) continue
    const spot =
      detail &&
      (MELEE.includes(pick.character.path ?? '')
        ? blockingSpot(detail, taken)
        : rangedSpot(detail, taken))
    return { ...pick, ...(spot ?? {}), why }
  }
  return null
}
