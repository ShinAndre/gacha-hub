import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createHandlers, savedSources, type Handlers } from '../../src/main/ipc'
import { providersFor } from '../../src/main/providers/registry'
import type { Provider } from '../../src/main/providers/types'
import { GAMES } from '../../src/shared/games'
import type { SourceState } from '../../src/shared/types'

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'gh-registry-'))
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(async () => {
  vi.restoreAllMocks()
  await rm(dir, { recursive: true, force: true, maxRetries: 5 })
})

const setup = (
  loadProviders: () => Promise<Provider<unknown>[]>
): { h: Handlers; sent: [string, unknown][] } => {
  const sent: [string, unknown][] = []
  const win = {
    isDestroyed: () => false,
    webContents: { send: (channel: string, value: unknown) => sent.push([channel, value]) }
  }
  const h = createHandlers(
    { userData: dir, getWindow: () => win as never, loadProviders, settingsRetry: 10 },
    async () => {}
  )
  return { h, sent }
}
const told = (sent: [string, unknown][]): unknown[] =>
  sent.filter(([c]) => c === 'hub:sourcesNotLoaded').map(([, v]) => v)

it('after three failures the page is told, once, and again when the sources can be loaded', async () => {
  let broken = true
  let attempts = 0
  const { h, sent } = setup(async () => {
    attempts++
    if (broken) throw new Error('Cannot find module')
    return []
  })
  const done = h.startupRefresh()
  await vi.waitFor(() => expect(attempts).toBeGreaterThan(5))
  expect(told(sent)).toEqual([true])
  expect(await h.getSourcesNotLoaded()).toBe(true)
  broken = false
  await done
  expect(told(sent)).toEqual([true, false])
  expect(await h.getSourcesNotLoaded()).toBe(false)
})

it('one or two failures are not worth a message', async () => {
  let attempts = 0
  const { h, sent } = setup(async () => {
    if (++attempts < 3) throw new Error('Cannot find module')
    return []
  })
  await h.startupRefresh()
  expect(told(sent)).toEqual([])
})

it('the saved copies are shown while the sources cannot be loaded, without those switched off', async () => {
  await mkdir(join(dir, 'data'))
  await writeFile(
    join(dir, 'settings.json'),
    JSON.stringify({ disabledProviders: ['ak.characters'] })
  )
  for (const game of ['zzz', 'ak']) {
    const data = [
      {
        id: '1',
        game,
        name: 'Alpha',
        rarity: 5,
        icon: 'https://x.test/i.png',
        art: 'https://x.test/a.png'
      }
    ]
    await writeFile(
      join(dir, 'data', `${game}.characters.json`),
      JSON.stringify({
        providerId: `${game}.characters`,
        sourceUrl: 'https://x.test',
        fetchedAt: '2026-12-01T00:00:00.000Z',
        data
      })
    )
  }
  const { h, sent } = setup(() => Promise.reject(new Error('Cannot find module')))
  await expect(h.refreshAll()).rejects.toThrow('Cannot find module')
  await vi.waitFor(() => expect(sent.filter(([c]) => c === 'hub:source')).toHaveLength(1))
  const [{ state, data }] = await h.getSources()
  expect(state).toMatchObject({
    providerId: 'zzz.characters',
    state: 'saved'
  } satisfies Partial<SourceState>)
  expect(data).toMatchObject([{ name: 'Alpha' }])
})

it('a saved copy is read as its source describes it', () => {
  const describe = ({
    id,
    game,
    kind,
    label
  }: Pick<Provider<unknown>, 'id' | 'game' | 'kind' | 'label'>): object => ({
    id,
    game,
    kind,
    label
  })
  const providers = GAMES.flatMap((g) => providersFor(g.id))
  expect(savedSources().map(describe)).toEqual(providers.map(describe))
  for (const [i, p] of providers.entries()) expect(savedSources()[i].schema, p.id).toBe(p.schema)
})
