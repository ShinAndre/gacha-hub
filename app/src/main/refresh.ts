import { readCache, writeCache } from './cache'
import type { Provider } from './providers/types'
import type { GameId, SourceState } from '../shared/types'

const msg = (e: unknown): string => (e instanceof Error ? e.message : String(e))

export async function runProvider<T>(
  p: Provider<T>,
  cacheDir: string,
  now: () => Date = () => new Date()
): Promise<{ state: SourceState; data: T | null }> {
  const base = { providerId: p.id, kind: p.kind, label: p.label }
  try {
    const raw = await p.fetch()
    const data = p.schema.parse(raw)
    const fetchedAt = now().toISOString()
    await writeCache(cacheDir, { providerId: p.id, sourceUrl: p.sourceUrl, fetchedAt, data })
    return { state: { ...base, state: 'fresh', fetchedAt }, data }
  } catch (e) {
    const error = msg(e)
    const cached = await readCache<T>(cacheDir, p.id)
    if (cached) {
      return { state: { ...base, state: 'saved', fetchedAt: cached.fetchedAt, error }, data: cached.data }
    }
    return { state: { ...base, state: 'error', error }, data: null }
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
        onUpdate(r.state, r.data)
      })
  )
}

export async function refreshAll(
  order: GameId[],
  current: GameId,
  providers: Provider<unknown>[],
  cacheDir: string,
  onUpdate: (s: SourceState, data: unknown) => void
): Promise<void> {
  const games = [current, ...order.filter((g) => g !== current)]
  for (const g of games) await refreshGame(g, providers, cacheDir, onUpdate)
}
