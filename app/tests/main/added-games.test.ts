import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createHandlers, type Handlers } from '../../src/main/ipc'
import { forgetPages } from '../../src/main/providers/added/pages'
import { loadSettings, saveSettings, DEFAULT_SETTINGS } from '../../src/main/settings'
import type { Provider } from '../../src/main/providers/types'
import { CharacterListSchema } from '../../src/shared/schemas'
import { setAddedGames } from '../../src/shared/added-games'
import { GAME_DATA } from '../../src/shared/game-data'
import { GAMES } from '../../src/shared/games'
import { BUILD_SOURCES, KNOWN_SOURCES } from '../../src/shared/sources'
import type { AddedGameId, Character, SourceState } from '../../src/shared/types'

const ID: AddedGameId = 'x-test-game'
const added = { id: ID, name: 'Test Game', color: '#112233' }
const page = (body: string): string => `<html><head></head><body>${body}</body></html>`
const HOME = page(
  ['test-game', ...Array.from({ length: 25 }, (_, i) => `game-${i}`)]
    .map((s) => `<a href="/${s}"><img src="/img/games/${s}-icon.webp"><span>${s}</span></a>`)
    .join('')
)

let dir: string
let sent: SourceState[]
let h: Handlers
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'gh-added-'))
  sent = []
  forgetPages()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      String(url) === 'https://www.gacha.gg/'
        ? new Response(HOME)
        : new Response('', { status: 404 })
    )
  )
  const win = {
    isDestroyed: () => false,
    webContents: {
      send: (channel: string, value: SourceState) => channel === 'hub:source' && sent.push(value)
    }
  }
  h = createHandlers(
    { userData: dir, getWindow: () => win as never, defaultMusicDir: join(dir, 'music') },
    async () => {}
  )
})
afterEach(async () => {
  setAddedGames([])
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  await rm(dir, { recursive: true, force: true, maxRetries: 5 })
})
const file = (): string => join(dir, 'settings.json')

it('a saved game is among the games, with its sources, once the settings are read', async () => {
  await saveSettings(file(), { ...DEFAULT_SETTINGS, games: [added], lastGame: ID })
  expect((await loadSettings(file())).lastGame).toBe(ID)
  expect(GAMES.at(-1)).toEqual({ ...added, implemented: true })
  expect(GAMES).toHaveLength(10)
  expect(KNOWN_SOURCES[ID]?.every((s) => s.id.startsWith(`${ID}.`))).toBe(true)
  expect(BUILD_SOURCES[ID].url).toBe('https://www.gacha.gg/test-game/characters')
  expect(GAME_DATA[ID].account).toBe(false)
})

it('one that cannot be read does not take the others with it', async () => {
  await writeFile(
    file(),
    JSON.stringify({
      ...DEFAULT_SETTINGS,
      lastGame: 'x-gone',
      games: [added, added, { id: '../evil', name: 'E', color: '#000000' }, { id: 'x-b' }]
    })
  )
  const s = await loadSettings(file())
  expect(s.games).toEqual([added])
  expect(s.lastGame).toBe('hsr')
})

it(
  'is added from the catalogue only, with a color and a music folder',
  { timeout: 15_000 },
  async () => {
    await expect(h.addGame('x-unknown')).rejects.toThrow('not in the catalogue')
    await expect(h.addGame('../../evil' as never)).rejects.toThrow('not in the catalogue')
    const s = await h.addGame(ID)
    expect(s.games).toEqual([
      { id: ID, name: 'test-game', color: expect.stringMatching(/^#[0-9a-f]{6}$/) }
    ])
    expect(await readdir(join(dir, 'music'))).toContain(ID)
    // only its own sources are asked, also when another refresh is running
    const twice = await h.addGame(ID)
    expect(twice.games).toHaveLength(1)
    // a busy computer takes more than the second that is waited by itself
    await vi.waitFor(() => expect(sent.length).toBeGreaterThan(0), 4000)
    expect(sent.every((x) => x.providerId.startsWith(`${ID}.`))).toBe(true)
    const other = await h.addGame('x-game-1')
    expect(new Set(other.games.map((g) => g.color)).size).toBe(2)
    await vi.waitFor(
      () => expect(sent.filter((x) => x.providerId.startsWith('x-game-1.')).length).toBe(8),
      4000
    )
    expect(sent.every((x) => x.providerId.startsWith('x-'))).toBe(true)
  }
)

it('its download does not wait for the refresh of the other games', async () => {
  let release = (): void => {}
  const held = new Promise<void>((done) => (release = done))
  const slow: Provider<unknown> = {
    id: 'hsr.characters',
    game: 'hsr',
    kind: 'characters',
    label: 'Slow',
    sourceUrl: 'https://x.test',
    schema: CharacterListSchema,
    fetch: async () => {
      await held
      return []
    }
  }
  const quick = { ...slow, id: `${ID}.characters`, game: ID, label: 'Quick' }
  quick.fetch = async () => [
    {
      id: 'aino',
      game: ID,
      name: 'Aino',
      rarity: 5,
      icon: 'https://x.test/i',
      art: 'https://x.test/a'
    }
  ]
  const states: SourceState[] = []
  const busy: boolean[] = []
  const g = createHandlers(
    {
      userData: dir,
      defaultMusicDir: join(dir, 'music'),
      providers: [slow, quick] as never,
      fetchBuf: async () => Buffer.alloc(0),
      getWindow: () =>
        ({
          isDestroyed: () => false,
          webContents: {
            send: (channel: string, value: never) => {
              if (channel === 'hub:source') states.push(value)
              if (channel === 'hub:refreshing') busy.push(value)
            }
          }
        }) as never
    },
    async () => {}
  )
  const all = g.startupRefresh()
  await g.addGame(ID)
  await vi.waitFor(() =>
    expect(states).toContainEqual(expect.objectContaining({ label: 'Quick', state: 'fresh' }))
  )
  expect(states.some((s) => s.label === 'Slow' && s.state === 'fresh')).toBe(false)
  expect(busy.at(-1)).toBe(true)
  release()
  await all
  expect(busy.at(-1)).toBe(false)
})

it('a page cannot write the list of games by itself', async () => {
  await expect(h.setSettings({ games: [added] })).rejects.toThrow('one at a time')
})

it('a game without characters has no preview', async () => {
  expect(await h.previewGame(ID)).toBeNull()
})

it('removed, its data goes, and what the person did stays', async () => {
  await saveSettings(file(), {
    ...DEFAULT_SETTINGS,
    games: [added, { ...added, id: 'x-test-game-2' }],
    lastGame: ID,
    owned: { [ID]: ['aino'], hsr: ['1'] },
    disabledProviders: [`${ID}.tier.game8`, 'hsr.account']
  })
  await mkdir(join(dir, 'data'), { recursive: true })
  for (const f of [`${ID}.characters.json`, 'x-test-game-2.characters.json', 'hsr.characters.json'])
    await writeFile(join(dir, 'data', f), '{}')
  await h.getSettings()
  const s = await h.removeGame(ID)
  expect(s.games.map((g) => g.id)).toEqual(['x-test-game-2'])
  expect(s.lastGame).toBe('hsr')
  expect(s.owned[ID]).toEqual(['aino'])
  expect(s.disabledProviders).toEqual(['hsr.account'])
  expect((await readdir(join(dir, 'data'))).sort()).toEqual([
    'hsr.characters.json',
    'x-test-game-2.characters.json'
  ])
  expect(GAMES.some((g) => g.id === ID)).toBe(false)
  await expect(h.removeGame('hsr' as never)).rejects.toThrow('only an added game')
})

it('the build comes from its page on gacha.gg, or else from Game8, and says which', async () => {
  await saveSettings(file(), { ...DEFAULT_SETTINGS, games: [added] })
  await mkdir(join(dir, 'data'), { recursive: true })
  const chars: Character[] = ['Aino', 'Bennett'].map((name) => ({
    id: name.toLowerCase(),
    game: ID,
    name,
    rarity: 5,
    icon: 'https://www.gacha.gg/img/i.webp',
    art: 'https://www.gacha.gg/img/a.webp'
  }))
  const save = (id: string, data: unknown): Promise<void> =>
    writeFile(
      join(dir, 'data', `${id}.json`),
      JSON.stringify({
        providerId: id,
        sourceUrl: 'https://x.test',
        fetchedAt: '2026-12-23T00:00:00.000Z',
        data
      })
    )
  await save(`${ID}.characters`, chars)
  await save(`${ID}.builds`, {
    Aino: 'https://game8.co/games/T/archives/1',
    Bennett: 'https://evil.test/x'
  })
  const pages: Record<string, string> = {
    'https://www.gacha.gg/test-game/characters/aino': page('<main></main>'),
    'https://www.gacha.gg/test-game/characters/bennett': page('<main></main>'),
    'https://game8.co/games/T/archives/1': page(
      '<div class="archive-style-wrapper"><h2>Aino Build</h2><table><tr><th>Weapon</th><td>Sword</td></tr></table></div>'
    )
  }
  const asked: string[] = []
  const g = createHandlers(
    {
      userData: dir,
      getWindow: () => null,
      fetchText: async (url) => {
        asked.push(url)
        return pages[url]
      }
    },
    async () => {}
  )
  await g.getSettings()
  const aino = await g.getBuild(ID, 'aino')
  expect(aino.state).toMatchObject({ state: 'fresh', label: 'Game8' })
  expect(aino.data?.variants[0].fields).toEqual([{ label: 'Weapon', values: ['Sword'] }])
  // the index may only lead to Game8
  expect((await g.getBuild(ID, 'bennett')).state.errorCode).toBe('not-found')
  expect(asked.some((u) => u.includes('evil'))).toBe(false)
})
