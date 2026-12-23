import { GAME_DATA } from '../shared/game-data'
import { CharacterListSchema } from '../shared/schemas'
import { requireNoLoss } from './guard'
import { sourceErrorCode } from './http'
import { readCache, writeCache } from './cache'
import { isPatienceOver, readRefusals, writeRefusals } from './refusals'
import { knownNames, type KnownNames } from './providers/known-names'
import { RefusedError } from './providers/tier-label'
import type { Provider } from './providers/types'
import type { GameId, SourceState } from '../shared/types'

const msg = (e: unknown): string => (e instanceof Error ? e.message : String(e))

/** Names of the saved roster of the game. */
async function rosterNames(p: Provider<unknown>, cacheDir: string): Promise<KnownNames | undefined> {
  const roster = await readCache(cacheDir, `${p.game}.characters`, CharacterListSchema)
  return roster ? knownNames(roster.data, GAME_DATA[p.game].aliases) : undefined
}

export async function runProvider<T>(
  p: Provider<T>,
  cacheDir: string,
  now: () => Date = () => new Date()
): Promise<{ state: SourceState; data: T | null }> {
  const base = { providerId: p.id, kind: p.kind, label: p.label }
  const started = now()
  const refusals = await readRefusals(cacheDir, p.id, started)
  const lenient = isPatienceOver(refusals, started)
  const acceptedNotes = new Set(refusals.acceptedNotes)
  try {
    const known = await rosterNames(p, cacheDir)
    const raw = await p.fetch(known, (note) => {
      if (lenient) acceptedNotes.add(note)
      return acceptedNotes.has(note)
    })
    const data = p.schema.parse(raw)
    if (p.kind === 'tier' || p.kind === 'characters') {
      const saved = await readCache(cacheDir, p.id, p.schema)
      if (saved) requireNoLoss(p.id, saved.data, data, lenient, known)
    }
    const fetchedAt = now().toISOString()
    // Without a copy on disk the data is still good for this session.
    try {
      await writeCache(cacheDir, { providerId: p.id, sourceUrl: p.sourceUrl, fetchedAt, data })
      if (refusals.refusedSince) await writeRefusals(cacheDir, p.id, { acceptedNotes: [...acceptedNotes] })
    } catch (e) {
      console.error(`${p.id} not saved in the cache`, e)
    }
    return { state: { ...base, state: 'fresh', fetchedAt }, data }
  } catch (e) {
    if (e instanceof RefusedError)
      await writeRefusals(cacheDir, p.id, { ...refusals, refusedSince: refusals.refusedSince ?? started.toISOString() }).catch((err) =>
        console.error(`${p.id}: refusal not recorded`, err)
      )
    const failed = { error: msg(e), errorCode: sourceErrorCode(e) }
    const cached = await readCache(cacheDir, p.id, p.schema)
    if (cached) {
      return { state: { ...base, state: 'saved', fetchedAt: cached.fetchedAt, ...failed }, data: cached.data }
    }
    return { state: { ...base, state: 'error', ...failed }, data: null }
  }
}

export async function refreshGame(
  game: GameId,
  providers: Provider<unknown>[],
  cacheDir: string,
  onUpdate: (s: SourceState, data: unknown) => void
): Promise<void> {
  await Promise.all(
    providers
      .filter((p) => p.game === game)
      .map(async (p) => {
        const r = await runProvider(p, cacheDir)
        try {
          onUpdate(r.state, r.data)
        } catch {
          /* a failing listener (e.g. closed window) must not abort the refresh */
        }
      })
  )
}

export async function refreshAll(
  order: GameId[],
  current: GameId,
  providers: Provider<unknown>[],
  cacheDir: string,
  onUpdate: (s: SourceState, data: unknown) => void,
  disabledProviders: string[] = []
): Promise<void> {
  const games = [current, ...order.filter((g) => g !== current)]
  const active = providers.filter((p) => !disabledProviders.includes(p.id))
  for (const g of games) await refreshGame(g, active, cacheDir, onUpdate)
}
