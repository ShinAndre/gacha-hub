import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { firstLook } from '../../src/main/first-look'
import { registerHub } from '../../src/main/hub'
import { createHandlers, type Handlers } from '../../src/main/ipc'
import type { Provider } from '../../src/main/providers/types'
import { ANIMATED_THEMES } from '../../src/shared/game-themes'
import { backgroundOf, LIGHT_BACKGROUND, THEME_BACKGROUND } from '../../src/shared/theme-background'
import type { GameId, SourceState } from '../../src/shared/types'

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'gh-start-'))
})
afterEach(() => rm(dir, { recursive: true, force: true, maxRetries: 5 }))

describe('calls of the page before the code behind them is loaded', () => {
  it('wait for it, then get the answer with their arguments', async () => {
    const answers = new Map<string, (event: never, ...args: unknown[]) => unknown>()
    let loaded: (h: Handlers) => void = () => {}
    const backend = new Promise<Handlers>((done) => (loaded = done))
    registerHub({ handle: (name, answer) => void answers.set(name, answer) }, () => backend)
    const setOwned = vi.fn().mockResolvedValue('saved')
    const answer = answers.get('hub:setOwned')!(null as never, 'hsr', '1005', true)
    expect(await Promise.race([answer, new Promise((r) => setTimeout(r, 20, 'waiting'))])).toBe(
      'waiting'
    )
    loaded({ setOwned } as unknown as Handlers)
    expect(await answer).toBe('saved')
    expect(setOwned).toHaveBeenCalledWith('hsr', '1005', true)
  })
  it('cover everything the preload offers', async () => {
    const names: string[] = []
    registerHub({ handle: (name) => void names.push(name) }, () => new Promise(() => {}))
    const preload = await readFile(join(__dirname, '../../src/preload/index.ts'), 'utf8')
    const invoked = [...preload.matchAll(/invoke\('(hub:\w+)'/g)].map((m) => m[1])
    expect(names.sort()).toEqual(invoked.sort())
  })
})

describe('saved data at the start', () => {
  const provider = (game: GameId, fetch: () => Promise<unknown>): Provider<unknown> => ({
    id: `${game}.tier`,
    game,
    kind: 'tier',
    label: 'T',
    sourceUrl: 'https://x.test',
    schema: z.array(z.string()),
    fetch
  })
  const start = async (
    providers: Provider<unknown>[],
    saved: Record<string, unknown>,
    disabledProviders: string[] = []
  ): Promise<{ sent: [SourceState, unknown][]; h: Handlers }> => {
    await mkdir(join(dir, 'data'), { recursive: true })
    await writeFile(
      join(dir, 'settings.json'),
      JSON.stringify({ lastGame: 'ak', disabledProviders })
    )
    for (const [id, data] of Object.entries(saved))
      await writeFile(
        join(dir, 'data', `${id}.json`),
        JSON.stringify({
          providerId: id,
          sourceUrl: 'https://x.test',
          fetchedAt: '2026-12-01T00:00:00.000Z',
          data
        })
      )
    const sent: [SourceState, unknown][] = []
    const send = (channel: string, state: SourceState, data: unknown): void => {
      if (channel === 'hub:source') sent.push([state, data])
    }
    const win = { isDestroyed: () => false, webContents: { send } } as never
    return {
      sent,
      h: createHandlers({ userData: dir, getWindow: () => win, providers }, async () => {})
    }
  }
  const summary = (sent: [SourceState, unknown][]): unknown[] =>
    sent.map(([s, data]) => [s.providerId, s.state, s.error, data])

  it('is shown while the network has not answered, the current game first', async () => {
    let answer: (data: unknown) => void = () => {}
    const slow = (): Promise<unknown> => new Promise((r) => (answer = r))
    const { sent, h } = await start([provider('hsr', async () => ['new']), provider('ak', slow)], {
      'hsr.tier': ['old hsr'],
      'ak.tier': ['old ak']
    })
    const refresh = h.refreshAll()
    await vi.waitFor(() => expect(sent).toHaveLength(2))
    expect(summary(sent)).toEqual([
      ['ak.tier', 'saved', undefined, ['old ak']],
      ['hsr.tier', 'saved', undefined, ['old hsr']]
    ])
    answer(['new'])
    await refresh
    expect(summary(sent).slice(2)).toEqual([
      ['ak.tier', 'fresh', undefined, ['new']],
      ['hsr.tier', 'fresh', undefined, ['new']]
    ])
  })
  it('never replaces what the network already gave, nor comes back at a later refresh', async () => {
    const { sent, h } = await start([provider('ak', async () => ['new'])], { 'ak.tier': ['old'] })
    await h.refreshAll()
    expect(sent.at(-1)![0].state).toBe('fresh')
    const before = sent.length
    await h.refreshAll()
    expect(sent.slice(before).map(([s]) => s.state)).toEqual(['fresh'])
  })
  it('of a disabled source stays hidden, and a damaged copy shows nothing', async () => {
    const wait = (): Promise<unknown> => new Promise((r) => setTimeout(r, 100, ['new']))
    const { sent, h } = await start(
      [provider('ak', wait), provider('hsr', wait)],
      { 'ak.tier': 'damaged', 'hsr.tier': ['old'] },
      ['hsr.tier']
    )
    await h.refreshAll()
    expect(summary(sent)).toEqual([['ak.tier', 'fresh', undefined, ['new']]])
  })
})

describe('theme of the first moments', () => {
  const file = (): string => join(dir, 'settings.json')
  it('is the saved one', async () => {
    await writeFile(file(), JSON.stringify({ theme: 'jade' }))
    expect(firstLook(file()).theme).toBe('jade')
  })
  it('knows the last game, whether the theme follows it and its light version', async () => {
    const saved = { theme: 'jade', followGame: false, light: true, lastGame: 'x-echocalypse' }
    await writeFile(file(), JSON.stringify(saved))
    expect(firstLook(file())).toMatchObject(saved)
    await writeFile(file(), JSON.stringify({ followGame: 1, light: 'yes', lastGame: 'nope' }))
    expect(firstLook(file())).toMatchObject({ followGame: true, light: false, lastGame: 'hsr' })
  })
  it('opens in the colour of the game, light or dark, and in the picked one for an added game', () => {
    const look = { theme: 'jade', followGame: true, light: false, lastGame: 'lc' } as const
    expect(backgroundOf(look)).toBe(THEME_BACKGROUND.mephisto)
    expect(backgroundOf({ ...look, light: true })).toBe(LIGHT_BACKGROUND.mephisto)
    expect(backgroundOf({ ...look, light: true, followGame: false })).toBe(THEME_BACKGROUND.jade)
    expect(backgroundOf({ ...look, lastGame: 'x-echocalypse' })).toBe(THEME_BACKGROUND.jade)
  })
  it.each(['{"theme":"toString"}', '{"theme":5}', 'null', '{"theme"'])(
    'is the default one for %s',
    async (text) => {
      await writeFile(file(), text)
      expect(firstLook(file()).theme).toBe('cinematico')
    }
  )
  it.each([
    ['{"intro":false}', false],
    ['{"intro":true}', true],
    ['{"intro":"no"}', true],
    ['{}', true]
  ])('opens with the animation or not: %s', async (text, intro) => {
    await writeFile(file(), text)
    expect(firstLook(file()).intro).toBe(intro)
  })
  it.each([
    ['{"introVoice":false}', false],
    ['{"introVoice":"no"}', true],
    ['{}', true]
  ])('opens with the voice or not: %s', async (text, voice) => {
    await writeFile(file(), text)
    expect(firstLook(file()).introVoice).toBe(voice)
  })
  it('is the default one without a file', () => expect(firstLook(file()).theme).toBe('cinematico'))
  it.each(Object.entries(THEME_BACKGROUND))(
    'has the background %s draws',
    async (theme, colour) => {
      const css = await readFile(
        join(__dirname, `../../src/renderer/src/themes/${theme}/tokens.css`),
        'utf8'
      )
      expect(/--bg:\s*([^;]+);/.exec(css)?.[1]).toBe(colour)
    }
  )
})

it.each(ANIMATED_THEMES)('the light version of %s has the background it draws', async (theme) => {
  const css = await readFile(
    join(__dirname, `../../src/renderer/src/themes/${theme}/light.css`),
    'utf8'
  )
  expect(/--bg:\s*([^;]+);/.exec(css)?.[1]).toBe(LIGHT_BACKGROUND[theme])
})

it('a theme that has been saved is passed on to the window', async () => {
  const onTheme = vi.fn()
  const h = createHandlers(
    { userData: dir, getWindow: () => null, providers: [], onTheme },
    async () => {}
  )
  await h.setSettings({ theme: 'jade' })
  await h.setSettings({ lastGame: 'ak' })
  expect(onTheme.mock.calls).toEqual([
    [expect.objectContaining({ theme: 'jade' })],
    // the theme may follow the game
    [expect.objectContaining({ theme: 'jade', lastGame: 'ak' })]
  ])
  await h.setSettings({ intro: false })
  await expect(h.setSettings({ theme: 'x' } as never)).rejects.toThrow()
  expect(onTheme).toHaveBeenCalledTimes(2)
})
