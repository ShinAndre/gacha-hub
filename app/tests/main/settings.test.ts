import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type Settings } from '../../src/main/settings'

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'gh-settings-'))
})
afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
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
      uid: { hsr: '800000000' },
      owned: { hsr: ['1001', '1002'] },
      disabledProviders: ['hsr.codes.x'],
      lastGame: 'zzz'
    }
    await saveSettings(f, s)
    expect(await loadSettings(f)).toEqual(s)
  })
})
