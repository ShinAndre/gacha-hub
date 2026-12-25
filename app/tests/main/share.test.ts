import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { lookOf } from '../../src/main/first-look'
import { createHandlers, type Handlers, type IpcDeps } from '../../src/main/ipc'
import { DEFAULT_SETTINGS, fromShared, toShare, type Settings } from '../../src/main/settings'

const LIST = 'PLaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
const mine: Settings = {
  ...structuredClone(DEFAULT_SETTINGS),
  theme: 'jade',
  light: true,
  uid: { hsr: '700000001' },
  owned: { hsr: ['1', '2'] },
  music: {
    enabled: true,
    volume: 80,
    dir: process.platform === 'win32' ? 'C:\\Music' : '/music',
    source: { hsr: 'youtube' },
    customPlaylists: { hsr: LIST }
  }
}

describe('the file for another device', () => {
  it('has all but what belongs to this one: folder, volume and music playing', () => {
    const { music, ...rest } = fromShared(toShare(mine))
    expect(mine).toMatchObject({ theme: rest.theme, light: rest.light, games: rest.games })
    expect(rest).toMatchObject({ uid: mine.uid, owned: mine.owned })
    expect(toShare(mine)).not.toMatch(/volume|enabled|"dir"/)
    expect(Object.keys(music!).sort()).toEqual(['customPlaylists', 'source'])
    expect(music!.customPlaylists).toMatchObject({ hsr: LIST, zzz: '' })
  })
  it.each(['', 'hello', '[]', '{"a":1}', '{"theme":"jade"}', '{"theme":"x","owned":{}}'])(
    'is not %j',
    (text) => expect(() => fromShared(text)).toThrow('no data of Gacha Hub')
  )
  it('is read also with a theme this version does not have', () => {
    const text = toShare({ ...mine, theme: 'later' as never })
    expect(fromShared(text)).toMatchObject({ theme: DEFAULT_SETTINGS.theme, owned: mine.owned })
  })
  it('leaves out what is not valid, as when reading the settings', () => {
    const text = JSON.stringify({ theme: 'jade', owned: { hsr: ['1'], nope: ['2'] }, uid: 5 })
    expect(fromShared(`\uFEFF${text}`)).toMatchObject({ owned: { hsr: ['1'] }, uid: {} })
  })
})

describe('saving and opening it', () => {
  let dir: string
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'gh-share-'))
    await writeFile(join(dir, 'settings.json'), JSON.stringify(mine))
  })
  afterEach(() => rm(dir, { recursive: true, force: true, maxRetries: 5 }))
  const setup = (deps: Partial<IpcDeps>): Handlers =>
    createHandlers({ userData: dir, getWindow: () => null, providers: [], ...deps }, async () => {})
  const saved = async (): Promise<Settings> =>
    JSON.parse(await readFile(join(dir, 'settings.json'), 'utf8'))

  it('saves the settings of now', async () => {
    const saveFile = vi.fn(async (name: string, text: string) => Boolean(name && text))
    expect(await setup({ saveFile }).exportData()).toBe(true)
    expect(saveFile).toHaveBeenCalledWith('gacha-hub-data.json', toShare(mine))
  })
  it('opens one, and keeps the music of this device', async () => {
    const other = { ...mine, theme: 'ruby' as const, owned: { zzz: ['9'] } }
    const onTheme = vi.fn()
    const h = setup({ openFile: async () => toShare(other), onTheme })
    expect(await h.importData()).toMatchObject({ theme: 'ruby', owned: { zzz: ['9'] } })
    expect(await saved()).toMatchObject({
      owned: { zzz: ['9'], hsr: [] },
      music: { volume: 80, dir: mine.music.dir }
    })
    expect(onTheme).toHaveBeenCalledWith(expect.objectContaining({ theme: 'ruby' }))
    await h.refreshAll()
  })
  it('changes nothing when cancelled or when it is another file', async () => {
    expect(await setup({ openFile: async () => null }).importData()).toBeNull()
    await expect(setup({ openFile: async () => '{}' }).importData()).rejects.toThrow()
    expect(await saved()).toEqual(mine)
  })
})

it('the first look of the page comes from the text of the settings, also a broken one', () => {
  expect(lookOf(JSON.stringify(mine))).toMatchObject({ theme: 'jade', light: true, intro: true })
  expect(lookOf('')).toEqual(lookOf('{"theme":3}'))
})
