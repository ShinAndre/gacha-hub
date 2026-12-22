import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import { readFileSync } from 'node:fs'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { holdQuit } from '../../src/main/quit'
import { settingsSettled, updateSettings } from '../../src/main/settings'

describe('holdQuit', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())
  const event = (): { preventDefault: Mock<() => void> } => ({ preventDefault: vi.fn() })

  it('waits for the pending work, then quits once', async () => {
    let done: () => void = () => {}
    const quit = vi.fn()
    const onWillQuit = holdQuit(() => new Promise<void>((r) => (done = r)), quit)
    const [first, second, last] = [event(), event(), event()]
    onWillQuit(first)
    onWillQuit(second)
    await vi.advanceTimersByTimeAsync(500)
    expect(first.preventDefault).toHaveBeenCalled()
    expect(second.preventDefault).toHaveBeenCalled()
    expect(quit).not.toHaveBeenCalled()
    done()
    await vi.advanceTimersByTimeAsync(0)
    expect(quit).toHaveBeenCalledTimes(1)
    onWillQuit(last)
    expect(last.preventDefault).not.toHaveBeenCalled()
  })

  it.each([
    ['never ends', () => new Promise<void>(() => {})],
    ['fails', () => Promise.reject(new Error('disk full'))]
  ])('quits anyway when the work %s', async (_n, work) => {
    const quit = vi.fn()
    holdQuit(work, quit)(event())
    await vi.advanceTimersByTimeAsync(3000)
    expect(quit).toHaveBeenCalledTimes(1)
  })
})

it('settingsSettled resolves after every queued write, also those added meanwhile', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'gh-quit-'))
  const file = join(dir, 's.json')
  void updateSettings(file, { music: { volume: 1 } }).then(() =>
    updateSettings(file, { music: { volume: 2 } })
  )
  await settingsSettled()
  expect(JSON.parse(await readFile(file, 'utf8')).music.volume).toBe(2)
  await rm(dir, { recursive: true, force: true })
})

it('the window cannot get too low for the player controls', () => {
  const main = readFileSync(join(__dirname, '../../src/main/index.ts'), 'utf8')
  expect(Number(/minHeight: (\d+)/.exec(main)?.[1])).toBeGreaterThanOrEqual(520)
})

it('the window that shows YouTube is sandboxed and isolated', () => {
  const main = readFileSync(join(__dirname, '../../src/main/index.ts'), 'utf8')
  for (const option of [
    'sandbox: true',
    'contextIsolation: true',
    'nodeIntegration: false',
    'nodeIntegrationInSubFrames: false'
  ])
    expect(main).toContain(option)
})
