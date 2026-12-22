// Real messages produced in main, classified by the renderer's buildErrorMessage.
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { writeCache } from '../../src/main/cache'
import { fetchJson, fetchText } from '../../src/main/http'
import { createHandlers } from '../../src/main/ipc'
import { hsrBuildIndexGame8 } from '../../src/main/providers/hsr/build-game8'
import { runProvider } from '../../src/main/refresh'
import { buildErrorMessage } from '../../src/shared/sourceErrors'

// Slug words that must not be read as a format change.
const URL_WITH_WORDS = 'https://a.test/best-layout-format-schema'

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'gh-errors-'))
})
afterEach(async () => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  await rm(dir, { recursive: true, force: true })
})

const stubFetch = (impl: (url: string, init: RequestInit) => Promise<Response>): void => {
  vi.stubGlobal('fetch', vi.fn(impl))
}
const failure = (p: Promise<unknown>): Promise<string> =>
  p.then(
    () => {
      throw new Error('expected a failure')
    },
    (e: Error) => e.message
  )

describe('http errors', () => {
  it.each([
    [404, 'Page not found on Game8'],
    [410, 'Page not found on Game8'],
    [403, 'Source unreachable']
  ])('HTTP %i', async (status, expected) => {
    stubFetch(async () => new Response('', { status }))
    const msg = await failure(fetchText(URL_WITH_WORDS, { retries: 0 }))
    expect(buildErrorMessage(msg)).toBe(expected)
  })

  it('timeout', async () => {
    stubFetch(
      (_url, init) =>
        new Promise((_res, rej) => {
          init.signal?.addEventListener('abort', () => rej(new Error('aborted')))
        })
    )
    const msg = await failure(fetchText(URL_WITH_WORDS, { timeoutMs: 20, retries: 0 }))
    expect(msg).toContain('timeout')
    expect(buildErrorMessage(msg)).toBe('Source unreachable')
  })

  it('network error', async () => {
    stubFetch(async () => {
      throw new Error('ECONNRESET')
    })
    const msg = await failure(fetchText(URL_WITH_WORDS, { retries: 0 }))
    expect(buildErrorMessage(msg)).toBe('Source unreachable')
  })

  it('invalid JSON', async () => {
    stubFetch(async () => new Response('<html>', { status: 200 }))
    const msg = await failure(fetchJson(URL_WITH_WORDS, { retries: 0 }))
    expect(buildErrorMessage(msg)).toBe('Source unreachable')
  })
})

describe('provider errors through refresh', () => {
  it('changed layout', async () => {
    stubFetch(async () => new Response('<html></html>', { status: 200 }))
    const r = await runProvider(hsrBuildIndexGame8, dir)
    expect(r.state.state).toBe('error')
    expect(buildErrorMessage(r.state.error)).toBe('Page format changed')
  })
})

describe('getBuild errors', () => {
  type Handlers = ReturnType<typeof createHandlers>
  const make = async (
    index: Record<string, string>,
    getText: (u: string) => Promise<string>
  ): Promise<Handlers> => {
    const cacheDir = join(dir, 'cache')
    const at = '2026-12-01T00:00:00.000Z'
    const kafka = { id: '1005', game: 'hsr', name: 'Kafka', rarity: 5, icon: '', art: '' }
    await writeCache(cacheDir, { providerId: 'hsr.characters', sourceUrl: 'x', fetchedAt: at, data: [kafka] })
    await writeCache(cacheDir, { providerId: 'hsr.buildindex.game8', sourceUrl: 'x', fetchedAt: at, data: index })
    return createHandlers(
      { userData: dir, getWindow: () => null, providers: [], fetchText: getText },
      async () => {}
    )
  }
  const message = async (h: Handlers): Promise<string> => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    return buildErrorMessage((await h.getBuild('hsr', '1005')).state.error)
  }

  it('disabled source', async () => {
    const h = await make({}, async () => '')
    await h.setSettings({ disabledProviders: ['hsr.buildindex.game8'] })
    expect(await message(h)).toBe('Source disabled in Settings')
  })

  it('no page on Game8', async () => {
    const h = await make({}, async () => '')
    expect(await message(h)).toBe('Page not found on Game8')
  })

  it('404 from the character page', async () => {
    stubFetch(async () => new Response('', { status: 404 }))
    const h = await make({ Kafka: URL_WITH_WORDS }, (u) => fetchText(u, { retries: 0 }))
    expect(await message(h)).toBe('Page not found on Game8')
  })

  it('page without a build section', async () => {
    const h = await make({ Kafka: URL_WITH_WORDS }, async () => '<html></html>')
    expect(await message(h)).toBe('Page format changed')
  })
})
