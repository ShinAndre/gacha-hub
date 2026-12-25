import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { HttpError } from '../../src/main/http'
import { createStageGuide, type StageGuideDeps } from '../../src/main/stage-guide'
import { readCache, writeCache } from '../../src/main/cache'
import type { StageIndex } from '../../src/shared/guides'

const stage = (id: string, path: string): StageIndex['groups'][number]['stages'][number] => ({
  id,
  path,
  code: '1-1',
  name: 'One',
  sanity: 6,
  exp: 0,
  lmd: 0,
  description: '',
  drops: []
})
const index: StageIndex = {
  groups: [
    {
      id: 'm',
      name: 'M',
      label: 'Episode 1',
      kind: 'campaign',
      stages: [stage('main_01', 'a/main_01'), stage('../x', 'a/x')]
    }
  ],
  items: {},
  enemies: {},
  units: {}
}
const level = JSON.stringify({ options: {}, mapData: { map: [], tiles: [] }, waves: [] })
const squads = JSON.stringify({ data: { data: [] } })

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'gh-stage-'))
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(async () => {
  vi.restoreAllMocks()
  await rm(dir, { recursive: true, force: true, maxRetries: 5 })
})
const make = (
  getText: StageGuideDeps['getText'],
  over: Partial<StageGuideDeps> = {}
): ReturnType<typeof createStageGuide> =>
  createStageGuide({
    cacheDir: dir,
    getText,
    writeCache: (c) => writeCache(dir, c),
    isDisabled: async () => false,
    getIndex: async () => index,
    ...over
  })
const HOUR = 3_600_000
const save = (ageHours: number): Promise<void> =>
  writeCache(dir, {
    providerId: 'ak.squads.main_01',
    sourceUrl: 'https://x.test',
    fetchedAt: new Date(Date.now() - ageHours * HOUR).toISOString(),
    data: []
  })

describe('the page of a stage', () => {
  it('asks once, also after a restart on the same day', async () => {
    const get = vi.fn(async () => level)
    const guide = make(get)
    const [a, b] = await Promise.all([guide.getStage('main_01'), guide.getStage('main_01')])
    expect(a).toBe(b)
    expect(a.state.state).toBe('fresh')
    guide.forget()
    expect((await make(get).getStage('main_01')).data).toEqual(a.data)
    expect(get).toHaveBeenCalledTimes(1)
  })
  it('looks in the archive only for a level that is gone', async () => {
    const get = vi.fn(async (url: string) => {
      if (url.includes('ArknightsAssets')) throw new HttpError('HTTP 404', url, 404)
      return level
    })
    expect((await make(get).getStage('main_01')).state.state).toBe('fresh')
    expect(get).toHaveBeenCalledTimes(2)
    const down = vi.fn(async (url: string) => Promise.reject(new HttpError('HTTP 503', url, 503)))
    await rm(join(dir, 'ak.stage.main_01.json'))
    expect((await make(down).getStage('main_01')).state.errorCode).toBe('unreachable')
    expect(down).toHaveBeenCalledTimes(1)
  })
  it('refuses an id that is not a stage, or that is no file name', async () => {
    const get = vi.fn(async () => level)
    await expect(make(get).getStage('other')).rejects.toThrow('Unknown stage.')
    await expect(make(get).getStage('../x')).rejects.toThrow('Unknown stage.')
    await expect(make(get).getSquadSteps(1.5)).rejects.toThrow('Unknown squad.')
    expect(get).not.toHaveBeenCalled()
  })
})

describe('the squads of a stage', () => {
  it('a copy of yesterday is asked again, and shown as saved without an answer', async () => {
    await save(30)
    const get = vi.fn(async (url: string) => Promise.reject(new HttpError('HTTP 503', url, 503)))
    const guide = make(get)
    expect(await guide.getSquads('main_01')).toMatchObject({ state: { state: 'saved' }, data: [] })
    // no answer is no answer: asked again the next time
    await guide.getSquads('main_01')
    expect(get).toHaveBeenCalledTimes(2)
  })
  it('a copy of today is used', async () => {
    await save(2)
    const get = vi.fn(async () => squads)
    expect((await make(get).getSquads('main_01')).state.state).toBe('fresh')
    expect(get).not.toHaveBeenCalled()
  })
  it('nothing is asked of a source that is switched off', async () => {
    const get = vi.fn(async () => squads)
    const guide = make(get, { isDisabled: async (id) => id === 'ak.squads' })
    expect((await guide.getSquads('main_01')).state.errorCode).toBe('disabled')
    expect(get).not.toHaveBeenCalled()
  })
  it('a changed format is not asked for again until the next refresh', async () => {
    const get = vi.fn(async () => '{}')
    const guide = make(get)
    for (let i = 0; i < 2; i++)
      expect((await guide.getSquads('main_01')).state.errorCode).toBe('layout')
    expect(get).toHaveBeenCalledTimes(1)
    guide.forget()
    await guide.getSquads('main_01')
    expect(get).toHaveBeenCalledTimes(2)
  })
})

const page = (...videos: [string, string][]): string =>
  `<script>var ytInitialData = ${JSON.stringify({
    list: videos.map(([contentId, content]) => ({
      lockupViewModel: { contentId, metadata: { lockupMetadataViewModel: { title: { content } } } }
    }))
  })};</script>`

describe('video guides', () => {
  const KYO = 'UUWwuijyo4x78iXup5hOvkbw'
  it('adds the newest videos of the channels, and keeps those read before', async () => {
    let feed = page(['AAAAAAAAAAA', '1-1 | Low End Squad |【Arknights】'])
    const get = vi.fn(async (url: string) => {
      if (!url.includes(KYO)) throw new HttpError('off', url, 500)
      return feed
    })
    const first = await make(get).getStageVideos('main_01')
    expect(first.state.state).toBe('fresh')
    expect(first.data?.[0]).toEqual({
      id: 'AAAAAAAAAAA',
      by: 'KyoStinV',
      label: 'Low end squad',
      several: false
    })
    // also those that come with the app
    expect(first.data?.length).toBeGreaterThan(1)

    const saved = (await readCache(dir, 'ak.videos', z.array(z.any())))!
    await writeCache(dir, { ...saved, fetchedAt: '2026-01-01T00:00:00.000Z' })
    feed = page(
      ['BBBBBBBBBBB', '1-1 | AFK Easy Strategy |【Arknights】'],
      ['CCCCCCCCCCC', '1-1 Endfield | AFK 【Arknights: Endfield】']
    )
    const ids = (await make(get).getStageVideos('main_01')).data?.map((v) => v.id)
    expect(ids).toEqual(expect.arrayContaining(['AAAAAAAAAAA', 'BBBBBBBBBBB']))
    expect(ids).not.toContain('CCCCCCCCCCC')
  })

  it('without YouTube it has those of the app, and none when the source is off', async () => {
    const get = vi.fn(async (url: string) => Promise.reject(new HttpError('off', url, 500)))
    const { state, data } = await make(get).getStageVideos('main_01')
    expect(state.state).toBe('error')
    expect(data?.length).toBeGreaterThan(0)
    const off = make(get, { isDisabled: async (id) => id === 'ak.videos' })
    expect((await off.getStageVideos('main_01')).data).toBeNull()
  })

  it('reads where the stage starts under the video', async () => {
    const text = JSON.stringify('Hello\n0:00 0-1\n12:05  1-1\n')
    const get = vi.fn(async () => `{"shortDescription":${text},"x":1}`)
    const guide = make(get)
    expect(await guide.getVideoStart('AAAAAAAAAAA', 'main_01')).toBe(725)
    await expect(guide.getVideoStart('../../etc', 'main_01')).rejects.toThrow('Unknown video')
    expect(get).toHaveBeenCalledTimes(1)
  })
})
