import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { writeCache } from '../../src/main/cache'
import { createCostsBook, type CostsBookDeps } from '../../src/main/costs-book'
import { HttpError } from '../../src/main/http'
import { COSTS_VERSION } from '../../src/shared/costs'
import type { Character } from '../../src/shared/types'

const alec: Character = { id: '1', game: 'x-g', name: 'Alec', rarity: 5, icon: 'i', art: 'a' }
const PAGE =
  '<div><h2>Upgrade costs</h2></div><div><section><h3>Levels</h3><ul><li><span class="inline-flex">Coin ×3</span></li></ul></section></div>'
let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'gh-costs-'))
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(async () => {
  vi.restoreAllMocks()
  await rm(dir, { recursive: true, force: true, maxRetries: 5 })
})
const make = (
  getText: CostsBookDeps['getText'],
  over: Partial<CostsBookDeps> = {}
): ReturnType<typeof createCostsBook> =>
  createCostsBook({
    cacheDir: dir,
    getText,
    getLargeText: getText,
    writeCache: (c) => writeCache(dir, c),
    isDisabled: async () => false,
    getRoster: async () => [alec],
    getBuildIndex: async () => undefined,
    ...over
  })

it('reads the costs of a character once, and keeps them', async () => {
  const getText = vi.fn(async () => PAGE)
  const answer = await make(getText).getCosts('x-g', '1')
  expect(answer.state).toMatchObject({ state: 'fresh', kind: 'costs', providerId: 'x-g.costs.1' })
  expect(answer.data?.parts).toEqual([{ name: 'Levels', items: [{ name: 'Coin', count: 3 }] }])
  // removing the game removes the files that start with its id
  expect(await readdir(dir)).toEqual(['x-g.costs.1.json'])
  expect((await make(getText).getCosts('x-g', '1')).data).toEqual(answer.data)
  expect(getText).toHaveBeenCalledTimes(1)
})
it('a page asked for by two characters at once is downloaded once', async () => {
  const getText = vi.fn(async () => PAGE)
  const book = make(getText, { getRoster: async () => [alec, { ...alec, name: 'Other' }] })
  await Promise.all([book.getCosts('x-g', '1'), book.getCosts('x-g', '1')])
  expect(getText).toHaveBeenCalledTimes(1)
})
it('says when the source does not have them, and does not insist until the next refresh', async () => {
  const getText = vi.fn(async (url: string): Promise<string> => {
    throw new HttpError('gone', url, 404)
  })
  const book = make(getText)
  expect((await book.getCosts('x-g', '1')).state.errorCode).toBe('not-found')
  await book.getCosts('x-g', '1')
  expect(getText).toHaveBeenCalledTimes(1)
  book.forget()
  await book.getCosts('x-g', '1')
  expect(getText).toHaveBeenCalledTimes(2)
})
it('asks nothing when the source is off, nor for somebody who is not in the list', async () => {
  const getText = vi.fn(async () => PAGE)
  const off = make(getText, { isDisabled: async (id) => id === 'x-g.costs' })
  expect((await off.getCosts('x-g', '1')).state.errorCode).toBe('disabled')
  await expect(make(getText).getCosts('x-g', '../x')).rejects.toThrow('Unknown character.')
  expect(getText).not.toHaveBeenCalled()
})
it('a copy kept by an older version, which counted less, is read again', async () => {
  await make(vi.fn(async () => PAGE)).getCosts('x-g', '1')
  const file = join(dir, 'x-g.costs.1.json')
  await writeFile(file, (await readFile(file, 'utf8')).replace(`"version":${COSTS_VERSION},`, ''))
  const getText = vi.fn(async () => PAGE)
  expect((await make(getText).getCosts('x-g', '1')).data?.version).toBe(COSTS_VERSION)
  expect(getText).toHaveBeenCalled()
})
