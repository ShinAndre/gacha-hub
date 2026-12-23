import { GAME_DATA } from '../shared/game-data'
import { isDiskStuck } from '../shared/disk'
import { CharacterListSchema } from '../shared/schemas'
import { requireNoLoss } from './guard'
import { sourceErrorCode } from './http'
import { checkCache, readCache, writeCache } from './cache'
import { isPatienceOver, NO_REFUSALS, readRefusals, withRefusal, writeRefusals } from './refusals'
import { knownNames, type KnownNames } from './providers/known-names'
import { RefusedError } from './providers/tier-label'
import type { Provider } from './providers/types'
import type { GameId, SourceState } from '../shared/types'

const msg = (e: unknown): string => (e instanceof Error ? e.message : String(e))

/** Names of the saved roster of the game. */
async function rosterNames(
  p: Provider<unknown>,
  cacheDir: string
): Promise<KnownNames | undefined> {
  const roster = await checkCache(cacheDir, `${p.game}.characters`, CharacterListSchema)
  return roster ? knownNames(roster.data, GAME_DATA[p.game].aliases) : undefined
}

export async function runProvider<T>(
  p: Provider<T>,
  cacheDir: string,
  now: () => Date = () => new Date()
): Promise<{ state: SourceState; data: T | null }> {
  const base = { providerId: p.id, kind: p.kind, label: p.label }
  const started = now()
  const record = await readRefusals(cacheDir, p.id, started)
  const refusals = record ?? NO_REFUSALS
  const lenient = isPatienceOver(refusals, started)
  const acceptedNotes = new Set(refusals.acceptedNotes)
  /** A file needed to check the new list could not be read: it is shown, but the saved copy may be better. */
  let unchecked = false
  const unlessStuck = <R>(reading: Promise<R>): Promise<R | null> =>
    reading.catch((e) => {
      if (!isDiskStuck(e)) throw e
      console.error(`${p.id} not checked against the saved data`, e)
      unchecked = true
      return null
    })
  try {
    const known = (await unlessStuck(rosterNames(p, cacheDir))) ?? undefined
    const raw = await p.fetch(
      known,
      (note) => {
        if (lenient) acceptedNotes.add(note)
        return acceptedNotes.has(note)
      },
      async () => (await unlessStuck(checkCache(cacheDir, p.id, p.schema)))?.data
    )
    const data = p.schema.parse(raw)
    if (p.kind === 'tier' || p.kind === 'characters') {
      const saved = await unlessStuck(checkCache(cacheDir, p.id, p.schema))
      if (saved) requireNoLoss(p.id, saved.data, data, lenient, known)
    }
    const fetchedAt = now().toISOString()
    if (unchecked) return { state: { ...base, state: 'fresh', fetchedAt }, data }
    // Without a copy on disk the data is still good for this session.
    try {
      await writeCache(cacheDir, { providerId: p.id, sourceUrl: p.sourceUrl, fetchedAt, data })
      if (record?.refusedSince)
        await writeRefusals(cacheDir, p.id, { refusedOn: [], acceptedNotes: [...acceptedNotes] })
    } catch (e) {
      console.error(`${p.id} not saved in the cache`, e)
    }
    return { state: { ...base, state: 'fresh', fetchedAt }, data }
  } catch (e) {
    if (record && e instanceof RefusedError)
      await writeRefusals(cacheDir, p.id, withRefusal(record, started)).catch((err) =>
        console.error(`${p.id}: refusal not recorded`, err)
      )
    const failed = { error: msg(e), errorCode: sourceErrorCode(e) }
    const cached = await readCache(cacheDir, p.id, p.schema)
    if (cached) {
      return {
        state: { ...base, state: 'saved', fetchedAt: cached.fetchedAt, ...failed },
        data: cached.data
      }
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
  // last: reading the skills takes a page for each character
  const [skills, others] = [true, false].map((s) =>
    active.filter((p) => (p.kind === 'skills') === s)
  )
  for (const g of games) await refreshGame(g, others, cacheDir, onUpdate)
  for (const g of games) await refreshGame(g, skills, cacheDir, onUpdate)
}
