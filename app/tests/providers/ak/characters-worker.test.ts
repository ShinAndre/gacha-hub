import { join } from 'node:path'
import { Worker, type WorkerOptions } from 'node:worker_threads'
import { build } from 'vite'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchBuffer, HttpError, sourceErrorCode } from '../../../src/main/http'
import { akCharacters } from '../../../src/main/providers/ak/characters'
import { parseAkCharacters } from '../../../src/main/providers/ak/parse-characters'
import { fixture, json } from './ak'

const bundle = vi.hoisted(() => ({ code: '' }))

vi.mock('../../../src/main/http', async (original) => ({
  ...(await original<typeof import('../../../src/main/http')>()),
  fetchBuffer: vi.fn()
}))
// What electron-vite makes of this import: a function that starts the bundled file as a thread.
vi.mock('../../../src/main/providers/ak/characters.worker?nodeWorker', () => ({
  default: (options: WorkerOptions) => new Worker(bundle.code, { ...options, eval: true })
}))

beforeAll(async () => {
  const result = await build({
    configFile: false,
    logLevel: 'silent',
    build: {
      ssr: join(__dirname, '../../../src/main/providers/ak/characters.worker.ts'),
      write: false,
      rollupOptions: { output: { format: 'cjs' } }
    }
  })
  const [{ output }] = [result].flat() as { output: { code: string }[] }[]
  bundle.code = output[0].code
})

/** The bytes in memory of their own, as a download gives them. */
const answer = (text: string): void => {
  const bytes = new TextEncoder().encode(text)
  vi.mocked(fetchBuffer).mockResolvedValue(Buffer.from(bytes.buffer, 0, bytes.length))
}
beforeEach(() => void vi.mocked(fetchBuffer).mockReset())

describe('akCharacters.fetch, with the real worker file', () => {
  it('gives the operators of the table, asked for once with a longer time limit', async () => {
    answer(fixture('characters.json'))
    expect(await akCharacters.fetch()).toEqual(parseAkCharacters(json('characters.json')))
    expect(vi.mocked(fetchBuffer).mock.calls).toEqual([
      [akCharacters.sourceUrl, { timeoutMs: 60_000, source: true }]
    ])
  })
  it('fails with the message of the parser', async () => {
    answer('{}')
    const error = await akCharacters.fetch().catch((e: unknown) => e)
    expect(String(error)).toMatch(/0 operators, expected at least 315/)
    expect(sourceErrorCode(error)).toBe('layout')
  })
  it('fails like every other source when the answer is no JSON', async () => {
    answer('{"char_002_amiya": ')
    const error = await akCharacters.fetch().catch((e: unknown) => e)
    expect(error).toBeInstanceOf(HttpError)
    expect(error).toMatchObject({
      message: `invalid JSON from ${akCharacters.sourceUrl}`,
      url: akCharacters.sourceUrl,
      status: 200
    })
  })
})
