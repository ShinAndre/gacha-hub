import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { z } from 'zod'
import { runProvider, refreshGame, refreshAll } from '../../src/main/refresh'
import { readCache, writeCache } from '../../src/main/cache'
import type { Provider } from '../../src/main/providers/types'
import type { GameId, SourceState } from '../../src/shared/types'
import { GAMES } from '../../src/shared/games'

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'gh-refresh-'))
})
afterEach(async () => {
  await rm(dir, { recursive: true, force: true, maxRetries: 5 })
})

const schema = z.object({ entries: z.array(z.string()).min(1) })
type D = z.infer<typeof schema>

function mk(fetchFn: () => Promise<D>, over: Partial<Provider<D>> = {}): Provider<D> {
  return {
    id: 'fake',
    game: 'hsr',
    kind: 'tier',
    label: 'Fake',
    sourceUrl: 'https://fake.test',
    schema,
    fetch: fetchFn,
    ...over
  }
}

const fixedNow = (): Date => new Date('2026-12-15T10:00:00.000Z')

it('the skills are read after every other source of every game', async () => {
  const asked: string[] = []
  const at = (game: GameId, kind: 'tier' | 'skills'): Provider<unknown> =>
    mk(
      async () => {
        asked.push(`${game} ${kind}`)
        return { entries: ['a'] }
      },
      { id: `${game}.${kind}`, game, kind }
    )
  const providers = [at('hsr', 'skills'), at('hsr', 'tier'), at('zzz', 'skills'), at('zzz', 'tier')]
  await refreshAll(['zzz', 'hsr'], 'hsr', providers, dir, () => {})
  expect(asked).toEqual(['hsr tier', 'zzz tier', 'hsr skills', 'zzz skills'])
})

describe('runProvider', () => {
  it('fresh on success', async () => {
    const r = await runProvider(
      mk(async () => ({ entries: ['a'] })),
      dir,
      fixedNow
    )
    expect(r.state.state).toBe('fresh')
    expect(r.state.fetchedAt).toBe('2026-12-15T10:00:00.000Z')
    expect(r.state.providerId).toBe('fake')
    expect(r.state.kind).toBe('tier')
    expect(r.state.label).toBe('Fake')
    expect(r.data).toEqual({ entries: ['a'] })
    const c = await readCache(dir, 'fake', schema)
    expect(c?.fetchedAt).toBe('2026-12-15T10:00:00.000Z')
    expect(c?.sourceUrl).toBe('https://fake.test')
    expect(c?.data).toEqual({ entries: ['a'] })
  })

  it('saved when fetch throws and cache exists', async () => {
    await writeCache(dir, {
      providerId: 'fake',
      sourceUrl: 'https://fake.test',
      fetchedAt: '2026-01-01T00:00:00.000Z',
      data: { entries: ['old'] }
    })
    const r = await runProvider(
      mk(async () => {
        throw new Error('timeout')
      }),
      dir,
      fixedNow
    )
    expect(r.state.state).toBe('saved')
    expect(r.state.fetchedAt).toBe('2026-01-01T00:00:00.000Z')
    expect(r.state.error).toContain('timeout')
    expect(r.data).toEqual({ entries: ['old'] })
  })

  it('error when fetch throws and no cache', async () => {
    const r = await runProvider(
      mk(async () => {
        throw new Error('offline')
      }),
      dir,
      fixedNow
    )
    expect(r.state.state).toBe('error')
    expect(r.state.error).toContain('offline')
    expect(r.data).toBeNull()
  })

  it('schema failure does not overwrite cache', async () => {
    await writeCache(dir, {
      providerId: 'fake',
      sourceUrl: 'https://fake.test',
      fetchedAt: '2026-01-01T00:00:00.000Z',
      data: { entries: ['old'] }
    })
    const file = join(dir, 'fake.json')
    const before = await readFile(file)
    const r = await runProvider(
      mk(async () => ({ entries: [] })),
      dir,
      fixedNow
    )
    expect(r.state.state).toBe('saved')
    expect(r.state.error).toBeTruthy()
    expect(r.data).toEqual({ entries: ['old'] })
    expect((await readFile(file)).equals(before)).toBe(true)
  })

  it('a saved copy that no longer fits the schema is not used', async () => {
    const old = {
      providerId: 'fake',
      sourceUrl: 'x',
      fetchedAt: '2026-01-01T00:00:00.000Z',
      data: { entries: 'old' }
    }
    await writeCache(dir, old)
    const offline = mk(async () => Promise.reject(new Error('offline')))
    expect(await runProvider(offline, dir, fixedNow)).toMatchObject({
      state: { state: 'error' },
      data: null
    })
  })

  it('fresh data is delivered also when it cannot be saved', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const notAFolder = join(dir, 'file')
    await writeFile(notAFolder, 'x')
    const r = await runProvider(
      mk(async () => ({ entries: ['a'] })),
      notAFolder,
      fixedNow
    )
    expect(r).toMatchObject({ state: { state: 'fresh' }, data: { entries: ['a'] } })
    expect(log).toHaveBeenCalled()
    log.mockRestore()
  })

  it('schema failure with no cache is error and writes nothing', async () => {
    const r = await runProvider(
      mk(async () => ({ entries: [] })),
      dir,
      fixedNow
    )
    expect(r.state.state).toBe('error')
    expect(await readCache(dir, 'fake', schema)).toBeNull()
  })
})

describe('refreshGame / refreshAll', () => {
  it('refreshGame reports each provider of the game', async () => {
    const seen: string[] = []
    const ps = [
      mk(async () => ({ entries: ['a'] }), { id: 'a' }),
      mk(async () => ({ entries: ['b'] }), { id: 'b' }),
      mk(async () => ({ entries: ['z'] }), { id: 'z', game: 'zzz' })
    ] as Provider<unknown>[]
    await refreshGame('hsr', ps, dir, (s) => seen.push(s.providerId))
    expect(seen.sort()).toEqual(['a', 'b'])
  })

  it('one failing provider does not stop the others', async () => {
    const seen: Record<string, string> = {}
    const ps = [
      mk(async () => Promise.reject(new Error('down')), { id: 'a' }),
      mk(
        () => {
          throw new Error('bug')
        },
        { id: 'b' }
      ),
      mk(async () => ({ entries: ['c'] }), { id: 'c' }),
      mk(async () => ({ entries: ['z'] }), { id: 'z', game: 'zzz' })
    ] as Provider<unknown>[]
    await refreshAll(['hsr', 'zzz'], 'hsr', ps, dir, (s) => (seen[s.providerId] = s.state))
    expect(seen).toEqual({ a: 'error', b: 'error', c: 'fresh', z: 'fresh' })
  })

  it('refreshAll orders current game first', async () => {
    const calls: { game: GameId; s: SourceState }[] = []
    const ps = [
      mk(async () => ({ entries: ['z'] }), { id: 'z', game: 'zzz' }),
      mk(async () => ({ entries: ['h'] }), { id: 'h', game: 'hsr' })
    ] as Provider<unknown>[]
    const byId = new Map(ps.map((p) => [p.id, p.game]))
    await refreshAll(['zzz', 'hsr'], 'hsr', ps, dir, (s) =>
      calls.push({ game: byId.get(s.providerId)!, s })
    )
    expect(calls).toHaveLength(2)
    expect(calls[0].game).toBe('hsr')
  })
})

describe('games', () => {
  it('lists 10 games, all implemented', () => {
    expect(GAMES.map((g) => g.id)).toEqual([
      'hsr',
      'zzz',
      'ak',
      'ef',
      'lc',
      'sp',
      'czn',
      'ww',
      'op',
      'fgo'
    ])
    expect(GAMES.filter((g) => g.implemented).map((g) => g.id)).toEqual([
      'hsr',
      'zzz',
      'ak',
      'ef',
      'lc',
      'sp',
      'czn',
      'ww',
      'op',
      'fgo'
    ])
  })
})

describe('refreshAll extras', () => {
  it('skips disabledProviders (no state emitted)', async () => {
    const seen: string[] = []
    const a = mk(async () => ({ entries: ['a'] }), { id: 'a' })
    const b = mk(async () => ({ entries: ['b'] }), { id: 'b' })
    await refreshAll(['hsr'], 'hsr', [a, b], dir, (s) => seen.push(s.providerId), ['b'])
    expect(seen).toEqual(['a'])
  })
  it('onUpdate throwing does not abort the refresh', async () => {
    const seen: string[] = []
    const a = mk(async () => ({ entries: ['a'] }), { id: 'a' })
    const b = mk(async () => ({ entries: ['b'] }), { id: 'b' })
    await expect(
      refreshAll(['hsr'], 'hsr', [a, b], dir, (s) => {
        seen.push(s.providerId)
        throw new Error('window closed')
      })
    ).resolves.toBeUndefined()
    expect(seen.sort()).toEqual(['a', 'b'])
  })
})
