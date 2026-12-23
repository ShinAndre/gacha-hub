import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mergeOwned, parseMihomo } from '../../../src/main/providers/hsr/account-mihomo'
import { createHandlers } from '../../../src/main/ipc'
import { HttpError } from '../../../src/main/http'
import { ShowcaseSchema } from '../../../src/shared/schemas'
import { loadSettings, updateSettings } from '../../../src/main/settings'
import raw from '../../../fixtures/hsr/mihomo-700000000.json'

const UID = '700000000'
const showcase = parseMihomo(raw, UID)

describe('parseMihomo', () => {
  it('reads player and characters', () => {
    expect(showcase.nickname).toBe('TestPlayer')
    expect(showcase.level).toBe(69)
    expect(showcase.uid).toBe(UID)
    expect(showcase.characters).toHaveLength(6)
    expect(() => ShowcaseSchema.parse(showcase)).not.toThrow()
  })
  it('maps Kafka equip and stats', () => {
    const k = showcase.characters.find((c) => c.id === '1005')!
    expect(k.lightCone?.name).toBe('Patience Is All You Need')
    expect(k.relics).toHaveLength(6)
    expect(k.sets).toContainEqual({ name: 'Band of Sizzling Thunder', num: 4 })
    expect(k.sets.filter((s) => s.name === 'Band of Sizzling Thunder')).toHaveLength(1)
    expect(k.finalStats.find((s) => s.field === 'crit_rate')?.display).toBe('13.7%')
    expect(k.finalStats.find((s) => s.field === 'hp')?.display).toBe('3450')
    expect(k.icon).toMatch(
      /^https:\/\/raw\.githubusercontent\.com\/Mar-7th\/StarRailRes\/master\/icon\//
    )
    expect(k.skills.every((s) => s.max > 1)).toBe(true)
  })
  it('rounds final stats the way Mihomo shows them', () => {
    // Mihomo gives base and bonus apart, each with the text it shows: alone, each must come out the same.
    let checked = 0
    for (const part of ['attributes', 'additions'] as const) {
      const other = part === 'attributes' ? 'additions' : 'attributes'
      const alone = parseMihomo(
        { ...raw, characters: raw.characters.map((c) => ({ ...c, [other]: [] })) },
        UID
      )
      raw.characters.forEach((c, i) => {
        const shown = c[part].map((s) => [s.field, s.display])
        expect(alone.characters[i].finalStats.map((s) => [s.field, s.display])).toEqual(shown)
        checked += shown.length
      })
    }
    expect(checked).toBeGreaterThan(80)
  })
  it('throws on bad shape', () => {
    expect(() => parseMihomo({}, UID)).toThrow()
  })
})

describe('mergeOwned', () => {
  it('unions without duplicates', () => {
    const r = mergeOwned(['1102', '1005'], showcase)
    expect(r).toContain('1102')
    expect(r).toContain('1005')
    expect(r.length).toBe(new Set(r).size)
    expect(mergeOwned(['1'], null)).toEqual(['1'])
  })
})

describe('linkAccount', () => {
  let dir = ''
  afterEach(async () => {
    vi.restoreAllMocks()
    if (dir) await rm(dir, { recursive: true, force: true, maxRetries: 5 })
  })
  const make = async (
    fetchJson: (u: string) => Promise<unknown>,
    writeCache?: unknown
  ): Promise<ReturnType<typeof createHandlers>> => {
    dir = await mkdtemp(join(tmpdir(), 'gh-acc-'))
    const h = createHandlers(
      {
        userData: dir,
        getWindow: () => null,
        providers: [],
        fetchJson: fetchJson as never,
        writeCache: writeCache as never
      },
      async () => {}
    )
    return h
  }
  it('rejects bad uid without network or settings write', async () => {
    const f = vi.fn()
    const h = await make(f)
    const r = await h.linkAccount('hsr', 'abc')
    expect(r.state.state).toBe('error')
    expect(r.state.error).toMatch(/UID/)
    expect(f).not.toHaveBeenCalled()
    expect(await loadSettings(join(dir, 'settings.json'))).toEqual(
      await loadSettings(join(dir, 'nope.json'))
    )
    await expect(readFile(join(dir, 'settings.json'))).rejects.toThrow()
  })
  it('rejects unknown game', async () => {
    const f = vi.fn()
    const h = await make(f)
    const r = await h.linkAccount('xx' as never, UID)
    expect(r.state.state).toBe('error')
    expect(f).not.toHaveBeenCalled()
  })
  it('success saves uid, merges owned, caches', async () => {
    const f = vi.fn().mockResolvedValue(raw)
    const h = await make(f)
    await updateSettings(join(dir, 'settings.json'), { owned: { hsr: ['1102'] } })
    const r = await h.linkAccount('hsr', UID)
    expect(f).toHaveBeenCalledWith(`https://api.mihomo.me/sr_info_parsed/${UID}?lang=en`)
    expect(r.state.state).toBe('fresh')
    expect(r.data?.characters).toHaveLength(6)
    const s = await loadSettings(join(dir, 'settings.json'))
    expect(s.uid.hsr).toBe(UID)
    expect(s.owned.hsr).toContain('1102')
    expect(s.owned.hsr).toContain('1005')
  })
  it('a character marked by hand while linking is not lost', async () => {
    const h = await make(async () => raw)
    const [, s] = await Promise.all([h.linkAccount('hsr', UID), h.setOwned('hsr', '1102', true)])
    expect(s.owned.hsr).toContain('1102')
    const { owned } = await loadSettings(join(dir, 'settings.json'))
    expect(owned.hsr).toEqual(expect.arrayContaining(['1102', '1005']))
    expect(owned.hsr).toHaveLength(7)
  })
  it('404 -> saved with cache of same uid, settings untouched', async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(raw)
      .mockRejectedValueOnce(new HttpError('HTTP 404', 'u', 404))
    const h = await make(f)
    const first = await h.linkAccount('hsr', UID)
    const file = join(dir, 'settings.json')
    const before = await loadSettings(file)
    const r = await h.linkAccount('hsr', UID)
    expect(r.state.state).toBe('saved')
    expect(r.state.label).toBe('Mihomo')
    expect(r.state.fetchedAt).toBe(first.state.fetchedAt)
    expect(r.state.error).toMatch(/UID/)
    expect(r.data?.uid).toBe(UID)
    expect(await loadSettings(file)).toEqual(before)
  })
  it('404 for a different uid -> error, no foreign cache, settings untouched', async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(raw)
      .mockRejectedValueOnce(new HttpError('HTTP 404', 'u', 404))
    const h = await make(f)
    await h.linkAccount('hsr', UID)
    const file = join(dir, 'settings.json')
    const before = await loadSettings(file)
    const r = await h.linkAccount('hsr', '123456789')
    expect(r.state.state).toBe('error')
    expect(r.state.label).toBe('Mihomo')
    expect(r.data).toBeNull()
    expect(await loadSettings(file)).toEqual(before)
    expect(before.uid.hsr).toBe(UID)
  })
  it('empty characters -> error, nothing written', async () => {
    const f = vi.fn().mockResolvedValue({ player: raw.player, characters: [] })
    const h = await make(f)
    const r = await h.linkAccount('hsr', UID)
    expect(r.state.state).toBe('error')
    expect(r.state.error).toBe(
      'Empty or private showcase: add characters to the in-game profile showcase and try again'
    )
    expect(r.data).toBeNull()
    await expect(readFile(join(dir, 'settings.json'))).rejects.toThrow()
    await expect(readFile(join(dir, 'data', 'hsr.account.json'))).rejects.toThrow()
  })
  it('empty characters with existing cache -> saved, cache/uid/owned kept', async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(raw)
      .mockResolvedValueOnce({ player: raw.player, characters: [] })
    const h = await make(f)
    const first = await h.linkAccount('hsr', UID)
    const file = join(dir, 'settings.json')
    const before = await loadSettings(file)
    const r = await h.linkAccount('hsr', UID)
    expect(r.state.state).toBe('saved')
    expect(r.state.fetchedAt).toBe(first.state.fetchedAt)
    expect(r.state.error).toMatch(/Empty or private showcase/)
    expect(r.data?.characters).toHaveLength(6)
    expect(await loadSettings(file)).toEqual(before)
  })
  it('a showcase that cannot be saved is shown and says so; uid and owned stay unchanged', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const h = await make(
      async () => raw,
      async () => {
        throw new Error('disk full')
      }
    )
    const r = await h.linkAccount('hsr', UID)
    expect(r.state.state).toBe('fresh')
    expect(r.state.error).toMatch(/could not be saved/)
    expect(r.state.error).not.toMatch(/check the UID/)
    expect(r.data?.characters).toHaveLength(6)
    await expect(readFile(join(dir, 'settings.json'))).rejects.toThrow()
  })
  it('the same when only the settings cannot be saved', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const h = await make(async () => {
      // readable before the request, not after it
      await mkdir(join(dir, 'settings.json'))
      return raw
    })
    const r = await h.linkAccount('hsr', UID)
    expect(r.state).toMatchObject({
      state: 'fresh',
      error: expect.stringMatching(/could not be saved/)
    })
    expect(r.data?.characters).toHaveLength(6)
  })
  it('404 on first ever link -> error, no settings file', async () => {
    const h = await make(async () => {
      throw new HttpError('HTTP 404', 'u', 404)
    })
    const r = await h.linkAccount('hsr', UID)
    expect(r.state.state).toBe('error')
    expect(r.data).toBeNull()
    await expect(readFile(join(dir, 'settings.json'))).rejects.toThrow()
  })
  it('non-hsr game -> error, no network', async () => {
    const f = vi.fn()
    const h = await make(f)
    const r = await h.linkAccount('zzz', UID)
    expect(r.state.state).toBe('error')
    expect(f).not.toHaveBeenCalled()
  })
})
