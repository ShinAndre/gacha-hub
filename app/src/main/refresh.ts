import { GAME_DATA } from '../shared/game-data'
import { CharacterListSchema } from '../shared/schemas'
import { isOutdated, requireNoLoss } from './guard'
import { sourceErrorCode } from './http'
import { readCache, writeCache } from './cache'
import { knownNames, type KnownNames } from './providers/known-names'
import type { Provider } from './providers/types'
import type { GameId, SourceState } from '../shared/types'

const msg = (e: unknown): string => (e instanceof Error ? e.message : String(e))

/** Names of the saved roster, with which a tier list tells its characters from other text. */
async function rosterNames(p: Provider<unknown>, cacheDir: string): Promise<KnownNames | undefined> {
  if (p.kind !== 'tier') return undefined
  const roster = await readCache(cacheDir, `${p.game}.characters`, CharacterListSchema)
  return roster ? knownNames(roster.data, GAME_DATA[p.game].aliases) : undefined
}

export async function runProvider<T>(
  p: Provider<T>,
  cacheDir: string,
  now: () => Date = () => new Date()
): Promise<{ state: SourceState; data: T | null }> {
  const base = { providerId: p.id, kind: p.kind, label: p.label }
  try {
    const before = p.kind === 'tier' ? await readCache(cacheDir, p.id, p.schema) : null
    const raw = await p.fetch(await rosterNames(p, cacheDir), before !== null && isOutdated(before, now()))
    const data = p.schema.parse(raw)
    if (p.kind === 'tier' || p.kind === 'characters') {
      const saved = await readCache(cacheDir, p.id, p.schema)
      if (saved) requireNoLoss(p.id, saved, data, now())
    }
    const fetchedAt = now().toISOString()
    // Without a copy on disk the data is still good for this session.
    await writeCache(cacheDir, { providerId: p.id, sourceUrl: p.sourceUrl, fetchedAt, data }).catch((e) =>
      console.error(`${p.id} not saved in the cache`, e)
    )
    return { state: { ...base, state: 'fresh', fetchedAt }, data }
  } catch (e) {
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
