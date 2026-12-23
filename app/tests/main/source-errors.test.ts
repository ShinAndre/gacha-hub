// Real messages produced in main, classified by the renderer's buildErrorMessage.
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { writeCache } from '../../src/main/cache'
import { fetchJson, fetchText, sourceErrorCode } from '../../src/main/http'
import { createHandlers } from '../../src/main/ipc'
import { hsrBuildIndexGame8 } from '../../src/main/providers/hsr/build-game8'
import { runProvider } from '../../src/main/refresh'
import { SourceStateSchema } from '../../src/shared/schemas'
import { buildErrorMessage } from '../../src/shared/sourceErrors'

// Slug words that must not be read as a format change.
const URL_WITH_WORDS = 'https://game8.co/best-layout-format-schema'

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'gh-errors-'))
})
afterEach(async () => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  await rm(dir, { recursive: true, force: true, maxRetries: 5 })
})

const stubFetch = (impl: (url: string, init: RequestInit) => Promise<Response>): void => {
  vi.stubGlobal('fetch', vi.fn(impl))
}
const failure = (p: Promise<unknown>): Promise<Error> =>
  p.then(
    () => {
      throw new Error('expected a failure')
    },
    (e: Error) => e
  )

describe('http errors', () => {
  it.each([
    [404, 'No build found at the source'],
    [403, 'Refused by the source'],
    [410, 'No build found at the source'],
    [451, 'Source unreachable']
  ])('HTTP %i', async (status, expected) => {
    stubFetch(async () => new Response('', { status }))
    const error = await failure(fetchText(URL_WITH_WORDS, { retries: 0 }))
    expect(buildErrorMessage(sourceErrorCode(error))).toBe(expected)
  })

  it('timeout', async () => {
    stubFetch(
      (_url, init) =>
        new Promise((_res, rej) => {
          init.signal?.addEventListener('abort', () => rej(new Error('aborted')))
        })
    )
    const error = await failure(fetchText(URL_WITH_WORDS, { timeoutMs: 20, retries: 0 }))
    expect(error.message).toContain('timeout')
    expect(buildErrorMessage(sourceErrorCode(error))).toBe('Source unreachable')
  })

  it('network error', async () => {
    stubFetch(async () => {
      throw new Error('ECONNRESET')
    })
    const error = await failure(fetchText(URL_WITH_WORDS, { retries: 0 }))
    expect(buildErrorMessage(sourceErrorCode(error))).toBe('Source unreachable')
  })

  it('invalid JSON', async () => {
    stubFetch(async () => new Response('<html>', { status: 200 }))
    const error = await failure(fetchJson(URL_WITH_WORDS, { retries: 0 }))
    expect(buildErrorMessage(sourceErrorCode(error))).toBe('Source unreachable')
  })
})

describe('provider errors through refresh', () => {
  it('changed layout', async () => {
    stubFetch(async () => new Response('<html></html>', { status: 200 }))
    const r = await runProvider(hsrBuildIndexGame8, dir)
    expect(r.state.state).toBe('error')
    expect(buildErrorMessage(r.state.errorCode)).toBe('Page format changed')
  })
  it('a hostile page keeps the saved copy', async () => {
    const data = { Kafka: 'https://x.test/kafka' }
    await writeCache(dir, {
      providerId: hsrBuildIndexGame8.id,
      sourceUrl: 'https://x.test',
      fetchedAt: '2026-12-01T00:00:00.000Z',
      data
    })
    stubFetch(async () => new Response(`<html>${'<b>'.repeat(50_000)}</html>`))
    const r = await runProvider(hsrBuildIndexGame8, dir)
    expect(r).toMatchObject({ state: { state: 'saved', errorCode: 'layout' }, data })
  })
})

describe('getBuild errors', () => {
  type Handlers = ReturnType<typeof createHandlers>
  const make = async (
    index: Record<string, string>,
    getText: (u: string) => Promise<string>
  ): Promise<Handlers> => {
    const cacheDir = join(dir, 'data')
    const at = '2026-12-01T00:00:00.000Z'
    const kafka = { id: '1005', game: 'hsr', name: 'Kafka', rarity: 5, icon: '', art: '' }
    await writeCache(cacheDir, {
      providerId: 'hsr.characters',
      sourceUrl: 'x',
      fetchedAt: at,
      data: [kafka]
    })
    await writeCache(cacheDir, {
      providerId: 'hsr.buildindex.game8',
      sourceUrl: 'x',
      fetchedAt: at,
      data: index
    })
    return createHandlers(
      { userData: dir, getWindow: () => null, providers: [], fetchText: getText },
      async () => {}
    )
  }
  const message = async (h: Handlers): Promise<string> => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    return buildErrorMessage((await h.getBuild('hsr', '1005')).state.errorCode)
  }

  it('disabled source', async () => {
    const h = await make({}, async () => '')
    await h.setSettings({ disabledProviders: ['hsr.buildindex.game8'] })
    expect(await message(h)).toBe('Source disabled in Settings')
  })

  it('no page on Game8', async () => {
    const h = await make({}, async () => '')
    expect(await message(h)).toBe('No build found at the source')
  })

  it('404 from the character page', async () => {
    stubFetch(async () => new Response('', { status: 404 }))
    const h = await make({ Kafka: URL_WITH_WORDS }, (u) => fetchText(u, { retries: 0 }))
    expect(await message(h)).toBe('No build found at the source')
  })

  it('page without a build section', async () => {
    const h = await make({ Kafka: URL_WITH_WORDS }, async () => '<html></html>')
    expect(await message(h)).toBe('Page format changed')
  })
})

describe('states', () => {
  it('one from before the codes is still valid; the words of its error do not count', () => {
    const old = {
      providerId: 'p',
      kind: 'build',
      label: 'P',
      state: 'error',
      error: 'HTTP 404, layout changed, disabled'
    }
    expect(SourceStateSchema.parse(old)).toEqual(old)
    expect(buildErrorMessage(undefined)).toBe('Source unreachable')
    expect(SourceStateSchema.parse({ ...old, errorCode: 'layout' }).errorCode).toBe('layout')
  })
})
