import { TierListSchema } from '../../../shared/schemas'
import type { GameId, TierEntry, TierList } from '../../../shared/types'
import { askWorker } from '../../ask-worker'
import { fetchBuffer } from '../../http'
import type { Provider } from '../types'

/** A character in one of the roles of its game. */
export interface Scored {
  id: string
  name: string
  mode: string
  /** only to compare within a mode */
  score: number
  doubt?: string
}

/** What is needed to calculate the tier list of a game; `rankers.ts` has how. */
export interface Calculation {
  game: GameId
  /** raised when the calculation changes: the saved list is made again */
  version: number
  sourceUrl: string
  /** the files of the game it is made from, in the order the ranker has them */
  files: string[]
  /** files whose names are only known from the first one; they come after the others */
  more?: (first: string) => string[]
  about: string[]
  /** the roles, in the order they are shown */
  modes: string[]
  /** fewer entries than these mean that the files changed their form */
  min: number
}

export const SOURCE = 'Gacha Hub'

/** Tiers, and the part of a role that is in each of them or higher. */
const TIERS: [tier: string, upTo: number][] = [
  ['SS', 0.1],
  ['S', 0.25],
  ['A', 0.45],
  ['B', 0.7],
  ['C', 0.9],
  ['D', 1]
]
const LETTERS = TIERS.map(([t]) => t)

/** What changed since the list of the last time, for a person to look at. */
function changesOf(modes: TierList['modes'], saved?: TierList): string[] {
  if (!saved) return []
  const before = new Map(
    saved.modes.flatMap((m) => m.entries.map((e) => [`${m.mode}|${e.characterId}`, e.tier]))
  )
  const added: string[] = []
  const moved: string[] = []
  for (const { mode, entries } of modes) {
    if (!saved.modes.some((m) => m.mode === mode)) continue
    for (const e of entries) {
      const was = before.get(`${mode}|${e.characterId}`)
      if (!was) added.push(`${e.sourceName} (${mode}, ${e.tier})`)
      else if (Math.abs(LETTERS.indexOf(was) - LETTERS.indexOf(e.tier)) >= 2)
        moved.push(`${e.sourceName} (${mode}, from ${was} to ${e.tier})`)
    }
  }
  const now = new Set(modes.flatMap((m) => m.entries.map((e) => `${m.mode}|${e.characterId}`)))
  const gone = saved.modes
    .filter((m) => modes.some((n) => n.mode === m.mode))
    .flatMap((m) =>
      m.entries
        .filter((e) => !now.has(`${m.mode}|${e.characterId}`))
        .map((e) => `${e.sourceName} (${m.mode})`)
    )
  return [
    ...(added.length ? [`New: ${added.join(', ')}.`] : []),
    ...(moved.length ? [`Moved by two tiers or more: ${moved.join(', ')}.`] : []),
    ...(gone.length ? [`No longer calculated: ${gone.join(', ')}.`] : [])
  ]
}

/** The ranking as a tier list, a mode for each role. */
export function calculatedList(
  c: Calculation,
  ranked: Scored[],
  basis: string,
  saved?: TierList
): TierList {
  const broken = ranked.filter((r) => !Number.isFinite(r.score))
  const modes = c.modes.flatMap((mode) => {
    const list = ranked
      .filter((r) => r.mode === mode && Number.isFinite(r.score))
      .sort((a, b) => b.score - a.score)
    if (list.length === 0) return []
    const entries = list.map(({ id, name, doubt }, i): TierEntry => ({
      characterId: id,
      sourceName: name,
      tier: TIERS.find(([, upTo]) => i < Math.max(1, Math.round(upTo * list.length)))![0],
      ...(doubt && { doubt })
    }))
    return [{ mode, tiers: LETTERS, entries }]
  })
  const total = modes.reduce((n, m) => n + m.entries.length, 0)
  if (total < c.min)
    throw new Error(`${SOURCE}: ${total} characters calculated, expected at least ${c.min}`)
  const names = [...new Set(broken.map((r) => r.name))]
  const checks = [
    ...(names.length ? [`Left out, the calculation gave no number: ${names.join(', ')}.`] : []),
    ...changesOf(modes, saved)
  ]
  return {
    source: SOURCE,
    sourceUrl: c.sourceUrl,
    experimental: { about: c.about, basis, ...(checks.length && { checks }) },
    modes
  }
}

/** Enough to tell two versions of the files apart. */
export function printOf(files: Uint8Array[]): string {
  let h = 5381
  for (const f of files) for (let i = 0; i < f.length; i++) h = (Math.imul(h, 33) ^ f[i]) >>> 0
  return h.toString(36)
}
const today = (): string => new Date().toISOString().slice(0, 10)

export interface Reading {
  read: (url: string) => Promise<Uint8Array>
  rank: (game: GameId, files: Uint8Array[]) => Promise<Scored[]>
  saved?: TierList
  day?: string
}
/** The files are asked for once a day, and the list is made again only when they changed. */
export async function readCalculated(
  c: Calculation,
  { read, rank, saved, day = today() }: Reading
): Promise<TierList> {
  const [version, savedDay, print] = saved?.experimental?.basis.split('|') ?? []
  const current = version === String(c.version) ? saved : undefined
  if (current && savedDay === day) return current
  const files = await Promise.all(c.files.map(read))
  if (c.more) {
    const more = c.more(new TextDecoder().decode(files[0]))
    // a few at a time: there is one for each character
    for (let i = 0; i < more.length; i += 8)
      files.push(...(await Promise.all(more.slice(i, i + 8).map(read))))
  }
  const now = printOf(files)
  const basis = `${c.version}|${day}|${now}`
  if (current && print === now)
    return { ...current, experimental: { ...current.experimental!, about: c.about, basis } }
  // another version of the calculation moves characters without anything new in the game
  return calculatedList(c, await rank(c.game, files), basis, current)
}

/** It takes seconds: doing it here would hold up the window. */
async function rankInWorker(game: GameId, files: Uint8Array[]): Promise<Scored[]> {
  // imported only here: outside the build (tests) the import would run the worker's code on this thread
  const { default: createWorker } = await import('./calculate.worker?nodeWorker')
  return askWorker<Scored[]>(createWorker({ workerData: { game, files } }), 180_000)
}

export const calculatedProvider = (c: Calculation): Provider<TierList> => ({
  id: `${c.game}.tier.calculated`,
  game: c.game,
  kind: 'tier',
  label: 'Gacha Hub (experimental)',
  sourceUrl: c.sourceUrl,
  schema: TierListSchema,
  fetch: async (_known, _acceptNote, saved) =>
    readCalculated(c, {
      read: (url) => fetchBuffer(url, { timeoutMs: 90_000, source: true }),
      rank: rankInWorker,
      saved: await saved?.()
    })
})
