import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  DEFAULT_SETTINGS,
  fromShared,
  loadSettings,
  saveSettings,
  toShare,
  type Settings
} from '../../src/main/settings'

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'gh-settings-'))
})
afterEach(async () => {
  await rm(dir, { recursive: true, force: true, maxRetries: 5 })
})

describe('settings', () => {
  it('defaults', () => {
    expect(DEFAULT_SETTINGS.theme).toBe('cinematico')
    expect(DEFAULT_SETTINGS.lastGame).toBe('hsr')
  })
  it('missing file -> defaults', async () => {
    expect(await loadSettings(join(dir, 'nope.json'))).toEqual(DEFAULT_SETTINGS)
  })
  it('invalid JSON -> defaults', async () => {
    const f = join(dir, 's.json')
    await writeFile(f, '{not json')
    expect(await loadSettings(f)).toEqual(DEFAULT_SETTINGS)
  })
  it('wrong shape -> defaults', async () => {
    const f = join(dir, 's.json')
    await writeFile(f, JSON.stringify({ theme: 'x' }))
    expect(await loadSettings(f)).toEqual(DEFAULT_SETTINGS)
  })
  it('roundtrip', async () => {
    const f = join(dir, 'sub', 's.json')
    const s: Settings = {
      theme: 'tattico',
      followGame: false,
      light: true,
      motion: false,
      pageEffect: 'game',
      pageFade: false,
      listMotion: false,
      intro: false,
      introVoice: false,
      uid: { hsr: '800000000' },
      owned: { hsr: ['1001', '1002'] },
      disabledProviders: ['hsr.codes.x'],
      lastGame: 'zzz',
      games: [],
      music: {
        enabled: true,
        volume: 20,
        dir: 'D:\\Music',
        source: { hsr: 'youtube' },
        customPlaylists: {}
      }
    }
    await saveSettings(f, s)
    expect(await loadSettings(f)).toEqual(s)
  })
})

import { readFile } from 'node:fs/promises'
import { updateSettings } from '../../src/main/settings'

describe('settings hardening', () => {
  it('invalid patch rejected, file unchanged', async () => {
    const f = join(dir, 's.json')
    await updateSettings(f, { uid: { hsr: '1' } })
    const before = await readFile(f, 'utf8')
    for (const bad of [{ theme: 'x' }, { uid: 5 }, { lastGame: 'foo' }, { evil: 1 }])
      await expect(updateSettings(f, bad)).rejects.toThrow()
    expect(await readFile(f, 'utf8')).toBe(before)
  })
  it('one corrupt field keeps the others', async () => {
    const f = join(dir, 's.json')
    await writeFile(f, JSON.stringify({ theme: 'bad', uid: { hsr: '9' }, lastGame: 'zzz' }))
    const s = await loadSettings(f)
    expect(s.theme).toBe('cinematico')
    expect(s.uid).toEqual({ hsr: '9' })
    expect(s.lastGame).toBe('zzz')
  })
  it('Fate/Grand Order, added before: its characters had other ids, so the chosen ones are dropped', async () => {
    const f = join(dir, 's.json')
    const old = {
      uid: { 'x-fate-grand-order': '7' },
      owned: { 'x-fate-grand-order': ['altria-caster'], hsr: ['1001'] },
      lastGame: 'x-fate-grand-order',
      games: [{ id: 'x-fate-grand-order', name: 'Fate/Grand Order', color: '#5a9be8' }]
    }
    await writeFile(f, JSON.stringify(old))
    const s = await loadSettings(f)
    expect(s).toMatchObject({ uid: { fgo: '7' }, lastGame: 'fgo', games: [] })
    expect(s.owned).toEqual({ hsr: ['1001'] })
  })
  it('a game that was added and is now of the app keeps what was saved of it', async () => {
    const f = join(dir, 's.json')
    const old = {
      uid: { 'x-outerplane': '7' },
      owned: { 'x-outerplane': ['valentine', 'holy-night-s-blessing-dianne'] },
      disabledProviders: ['x-outerplane.tier.gachagg', 'hsr.tier.game8'],
      lastGame: 'x-outerplane',
      games: [
        { id: 'x-outerplane', name: 'OUTERPLANE', color: '#e8895a' },
        { id: 'x-echocalypse', name: 'Echocalypse', color: '#5ac8b8' }
      ],
      music: {
        source: { 'x-outerplane': 'youtube' },
        customPlaylists: { 'x-outerplane': 'PLMD2lIkqxSiQabc' }
      }
    }
    await writeFile(f, JSON.stringify(old))
    const s = await loadSettings(f)
    expect(s).toMatchObject({
      uid: { op: '7' },
      owned: { op: ['valentine', 'holy-nights-blessing-dianne'] },
      disabledProviders: ['op.tier.gachagg', 'hsr.tier.game8'],
      lastGame: 'op',
      music: { source: { op: 'youtube' }, customPlaylists: { op: 'PLMD2lIkqxSiQabc' } }
    })
    expect(s.games.map((g) => g.id)).toEqual(['x-echocalypse'])
    // what is already saved with its own id stays
    await writeFile(f, JSON.stringify({ ...old, owned: { ...old.owned, op: ['stella'] } }))
    expect((await loadSettings(f)).owned).toEqual({ op: ['stella'] })
    // and the file of another device, from before
    expect(fromShared(JSON.stringify({ app: 'gacha-hub', ...old })).owned).toMatchObject({
      op: ['valentine', 'holy-nights-blessing-dianne']
    })
  })
  it('keeps the characters over each game apart, in the shared file too', async () => {
    const f = join(dir, 's.json')
    await updateSettings(f, { overlayTeam: { lc: ['a'] } })
    const s = await updateSettings(f, { overlayTeam: { czn: ['b'] } })
    expect(s.overlayTeam).toEqual({ lc: ['a'], czn: ['b'] })
    expect(await loadSettings(f)).toEqual(s)
    expect(fromShared(toShare(s)).overlayTeam).toMatchObject({ lc: ['a'], czn: ['b'], hsr: [] })
    expect((await updateSettings(f, { overlayAccepted: ['lc'] })).overlayAccepted).toEqual(['lc'])
    await expect(updateSettings(f, { overlayAccepted: ['ww'] })).rejects.toThrow()
    const many = Array.from({ length: 13 }, String)
    await expect(updateSettings(f, { overlayTeam: { lc: many } })).rejects.toThrow()
  })
  it('merges uid/owned per game key', async () => {
    const f = join(dir, 's.json')
    await updateSettings(f, { uid: { hsr: '1' }, owned: { hsr: ['a'] } })
    const s = await updateSettings(f, { uid: { zzz: '2' }, owned: { zzz: ['b'] } })
    expect(s.uid).toEqual({ hsr: '1', zzz: '2' })
    expect(s.owned).toEqual({ hsr: ['a'], zzz: ['b'] })
  })
  it('undefined in a patch changes nothing', async () => {
    const f = join(dir, 's.json')
    const before = await updateSettings(f, {
      theme: 'jade',
      uid: { hsr: '1' },
      owned: { hsr: ['a'] },
      music: { volume: 7, source: { hsr: 'local' } }
    })
    const patch = {
      theme: undefined,
      owned: undefined,
      disabledProviders: undefined,
      music: { volume: undefined, source: undefined }
    }
    expect(await updateSettings(f, patch)).toEqual(before)
    expect(await updateSettings(f, { theme: undefined, music: undefined })).toEqual(before)
    expect(await loadSettings(f)).toEqual(before)
  })
  it('a patch given as a function sees every earlier change', async () => {
    const f = join(dir, 's.json')
    const add = (id: string) => (cur: Settings) => ({
      owned: { hsr: [...(cur.owned.hsr ?? []), id] }
    })
    await Promise.all(['a', 'b', 'c'].map((id) => updateSettings(f, add(id))))
    expect((await loadSettings(f)).owned.hsr).toEqual(['a', 'b', 'c'])
  })
  it('a queued task can queue another and wait for it', async () => {
    const f = join(dir, 's.json')
    const { enqueueSettings } = await import('../../src/main/settings')
    const outer = enqueueSettings(async () => (await updateSettings(f, { theme: 'ruby' })).theme)
    const later = updateSettings(f, { lastGame: 'zzz' })
    expect(await outer).toBe('ruby')
    expect(await later).toMatchObject({ theme: 'ruby', lastGame: 'zzz' })
  })
  it('work left running by a finished task takes its turn in the queue', async () => {
    const f = join(dir, 's.json')
    const { enqueueSettings } = await import('../../src/main/settings')
    let left: Promise<Settings> | undefined
    let go: () => void = () => {}
    const gate = new Promise<void>((r) => (go = r))
    await enqueueSettings(async () => {
      left = gate.then(() => updateSettings(f, { uid: { hsr: '1' } }))
    })
    go()
    await Promise.all([left, updateSettings(f, { uid: { zzz: '2' } })])
    expect((await loadSettings(f)).uid).toEqual({ hsr: '1', zzz: '2' })
  })
  it('concurrent updates all survive', async () => {
    const f = join(dir, 's.json')
    const games = ['hsr', 'zzz', 'ak', 'ef', 'lc', 'sp', 'czn'] as const
    await Promise.all(games.map((g) => updateSettings(f, { uid: { [g]: g } })))
    expect(Object.keys((await loadSettings(f)).uid).sort()).toEqual([...games].sort())
  })
})

describe('queued reads', () => {
  it('a loadSettings queued after updateSettings sees the new value', async () => {
    const d = await mkdtemp(join(tmpdir(), 'gh-set-'))
    const f = join(d, 'settings.json')
    const { enqueueSettings } = await import('../../src/main/settings')
    const w = updateSettings(f, { disabledProviders: ['x'] })
    const r = enqueueSettings(() => loadSettings(f))
    await w
    expect((await r).disabledProviders).toEqual(['x'])
    await rm(d, { recursive: true, force: true, maxRetries: 5 })
  })
})

describe('music settings', () => {
  const MINE = 'PLrW30tpD-i8bRl9xA9ePetuNhKW6SOJd3'
  it('personal playlists are saved per game and removed with an empty value', async () => {
    const f = join(dir, 's.json')
    await updateSettings(f, { music: { customPlaylists: { hsr: MINE }, volume: 7 } })
    await updateSettings(f, { music: { customPlaylists: { sp: MINE } } })
    expect((await loadSettings(f)).music.customPlaylists).toEqual({ hsr: MINE, sp: MINE })
    const s = await updateSettings(f, { music: { customPlaylists: { hsr: '' } } })
    expect(s.music.customPlaylists).toEqual({ sp: MINE })
    expect(s.music.volume).toBe(7)
    expect((await loadSettings(f)).music.customPlaylists).toEqual({ sp: MINE })
  })
  it.each(['WL', 'RDGxT66LIBcE8', 'https://www.youtube.com/playlist?list=' + MINE, 'a b'])(
    'refuses %s as a personal playlist',
    async (id) => {
      const f = join(dir, 's.json')
      await expect(updateSettings(f, { music: { customPlaylists: { hsr: id } } })).rejects.toThrow()
    }
  )
  it('an invalid stored personal playlist is ignored, the others stay', async () => {
    const f = join(dir, 's.json')
    const customPlaylists = { hsr: 'WL', zzz: 5, nope: MINE, czn: MINE }
    await writeFile(f, JSON.stringify({ music: { volume: 9, customPlaylists } }))
    const { music } = await loadSettings(f)
    expect(music.customPlaylists).toEqual({ czn: MINE })
    expect(music.volume).toBe(9)
    await writeFile(f, JSON.stringify({ music: { volume: 9, customPlaylists: 'x' } }))
    expect((await loadSettings(f)).music.customPlaylists).toEqual({})
  })
  it('a file from before the player loads with the music defaults', async () => {
    const f = join(dir, 's.json')
    await writeFile(
      f,
      JSON.stringify({ theme: 'jade', uid: {}, owned: {}, disabledProviders: [], lastGame: 'zzz' })
    )
    const s = await loadSettings(f)
    expect(s.theme).toBe('jade')
    expect(s.music).toEqual({
      enabled: false,
      volume: 50,
      dir: '',
      source: {},
      customPlaylists: {}
    })
  })
  it('one bad music field does not touch the others', async () => {
    const f = join(dir, 's.json')
    await writeFile(
      f,
      JSON.stringify({
        music: {
          enabled: true,
          volume: 900,
          dir: 'relative',
          source: { hsr: 'local', zzz: 'spotify', foo: 'local' }
        }
      })
    )
    expect((await loadSettings(f)).music).toEqual({
      enabled: true,
      volume: 50,
      dir: '',
      source: { hsr: 'local' },
      customPlaylists: {}
    })
  })
  it('merges per key and per game', async () => {
    const f = join(dir, 's.json')
    await updateSettings(f, { music: { volume: 10, source: { hsr: 'youtube' } } })
    const s = await updateSettings(f, { music: { enabled: true, source: { zzz: 'local' } } })
    expect(s.music).toEqual({
      enabled: true,
      volume: 10,
      dir: '',
      source: { hsr: 'youtube', zzz: 'local' },
      customPlaylists: {}
    })
  })
  it('rejects invalid music patches', async () => {
    const f = join(dir, 's.json')
    for (const music of [
      { volume: 101 },
      { volume: -1 },
      { source: { hsr: 'x' } },
      { evil: 1 },
      { dir: 'relative' }
    ])
      await expect(updateSettings(f, { music })).rejects.toThrow()
  })
})

import { spawn } from 'node:child_process'
import { copyFile, readdir } from 'node:fs/promises'
import { enqueueSettings } from '../../src/main/settings'

/** Opens the file with no sharing, as another Windows program may do; resolves to the function that closes it. */
async function lock(file: string): Promise<() => Promise<void>> {
  const script = `$f=[IO.File]::Open('${file}','Open','ReadWrite','None');'locked';[Console]::In.ReadLine();$f.Close()`
  const p = spawn('powershell.exe', ['-NoProfile', '-Command', script])
  const closed = new Promise<void>((r) => p.on('close', () => r()))
  await new Promise<void>((resolve, reject) => {
    p.stdout.once('data', () => resolve())
    p.on('close', () => reject(new Error('the file was not locked')))
  })
  return () => {
    p.stdin.end('\n')
    return closed
  }
}

describe('a settings file that cannot be read is never replaced by defaults', () => {
  const mine = { uid: { hsr: '800000000' }, owned: { hsr: ['1005'] } }

  it.runIf(process.platform === 'win32')(
    'locked: reads and updates fail, then all is as before',
    async () => {
      const f = join(dir, 's.json')
      await updateSettings(f, mine)
      const before = await readFile(f, 'utf8')
      const unlock = await lock(f)
      try {
        await expect(loadSettings(f)).rejects.toMatchObject({ code: 'EBUSY' })
        await expect(updateSettings(f, { theme: 'jade' })).rejects.toMatchObject({ code: 'EBUSY' })
      } finally {
        await unlock()
      }
      expect(await readFile(f, 'utf8')).toBe(before)
      expect(await updateSettings(f, { theme: 'jade' })).toMatchObject({ ...mine, theme: 'jade' })
    },
    20_000
  )

  it.runIf(process.platform === 'win32')(
    'locked for a moment: the update waits',
    async () => {
      const f = join(dir, 's.json')
      await updateSettings(f, mine)
      const unlock = await lock(f)
      const update = updateSettings(f, { theme: 'jade' })
      await new Promise((r) => setTimeout(r, 100))
      await unlock()
      expect(await update).toMatchObject({ ...mine, theme: 'jade' })
    },
    20_000
  )

  it('truncated: a copy is kept before starting from defaults, and an earlier different copy too', async () => {
    const f = join(dir, 's.json')
    await updateSettings(f, mine)
    const text = (await readFile(f, 'utf8')).slice(0, 60)
    const damage = async (t: string): Promise<void> => {
      await writeFile(f, t)
      expect(await loadSettings(f)).toEqual(DEFAULT_SETTINGS)
      expect((await updateSettings(f, { theme: 'jade' })).theme).toBe('jade')
    }
    await damage(text)
    expect(await readFile(`${f}.bad`, 'utf8')).toBe(text)
    await damage(text)
    expect(await readdir(dir)).toHaveLength(2)
    await damage('[]')
    const names = await readdir(dir)
    expect(names).toHaveLength(3)
    expect(await readFile(`${f}.bad`, 'utf8')).toBe(text)
    const dated = names.find((n) => /^s\.json\.bad\.\d{4}-\d\d-\d\d/.test(n))
    expect(await readFile(join(dir, dated!), 'utf8')).toBe('[]')
  })

  it.each(['source', 'customPlaylists'])('an unknown game in %s is not damage', async (field) => {
    const f = join(dir, 's.json')
    await writeFile(f, JSON.stringify({ music: { [field]: { later: 'x' } } }))
    await updateSettings(f, { lastGame: 'zzz' })
    expect(await readdir(dir)).toEqual(['s.json'])
  })

  it.each([
    ['a field', { theme: 'neon', uid: { hsr: '1' } }],
    ['a list', { owned: { hsr: 'x' } }],
    ['the music', { music: 5 }],
    ['a music field', { music: { volume: 900 } }],
    ['the music of a game', { music: { source: { hsr: 'spotify' } } }],
    ['the playlist of a game', { music: { customPlaylists: { hsr: 'nope' } } }],
    ['the playlists', { music: { customPlaylists: 5 } }]
  ])('%s that is not valid: a copy is kept before the save drops it', async (_name, content) => {
    const f = join(dir, 's.json')
    const text = JSON.stringify(content)
    for (let i = 0; i < 2; i++) {
      await writeFile(f, text)
      await updateSettings(f, { lastGame: 'zzz' })
      expect(await readFile(`${f}.bad`, 'utf8')).toBe(text)
    }
    await updateSettings(f, { lastGame: 'hsr' })
    expect(await readdir(dir)).toHaveLength(2)
  })

  it('missing and unknown fields are not damage', async () => {
    const f = join(dir, 's.json')
    await writeFile(f, JSON.stringify({ later: 1, music: { later: 1, source: { later: 'x' } } }))
    await updateSettings(f, { theme: 'jade' })
    expect(await readdir(dir)).toEqual(['s.json'])
  })

  it('one copy per content, dated ones included', async () => {
    const f = join(dir, 's.json')
    for (const text of ['{a', '{b', '{a', '{b', '{b']) {
      await writeFile(f, text)
      await updateSettings(f, { theme: 'jade' })
    }
    expect(await readdir(dir)).toHaveLength(3)
  })

  it('reading a damaged file changes nothing on disk', async () => {
    const f = join(dir, 's.json')
    await writeFile(f, '{"uid"')
    await copyFile(f, join(dir, 'copy'))
    await loadSettings(f)
    expect((await readdir(dir)).sort()).toEqual(['copy', 's.json'])
    expect(await readFile(f, 'utf8')).toBe('{"uid"')
  })
})

describe('updates started together inside one queued task', () => {
  it('all survive', async () => {
    const f = join(dir, 's.json')
    await enqueueSettings(() =>
      Promise.all(
        (['hsr', 'zzz', 'ak', 'ef'] as const).map((g) => updateSettings(f, { uid: { [g]: g } }))
      )
    )
    expect((await loadSettings(f)).uid).toEqual({ hsr: 'hsr', zzz: 'zzz', ak: 'ak', ef: 'ef' })
  })
  it('the next task waits for one that was not awaited', async () => {
    const f = join(dir, 's.json')
    void enqueueSettings(async () => {
      void updateSettings(f, { uid: { hsr: '1' } })
    })
    expect((await updateSettings(f, { uid: { zzz: '2' } })).uid).toEqual({ hsr: '1', zzz: '2' })
  })
})
