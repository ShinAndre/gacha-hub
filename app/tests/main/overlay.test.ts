import { afterEach, beforeEach, expect, it, vi } from 'vitest'

interface Fake {
  shown: boolean
  gone: boolean
  sent: unknown[][]
}
const { windows, shortcuts, sources } = vi.hoisted(() => ({
  windows: [] as Fake[],
  shortcuts: new Map<string, () => void>(),
  sources: { list: [] as { name: string; id: string }[] }
}))
vi.mock('electron', () => {
  class BrowserWindow implements Fake {
    shown = false
    gone = false
    sent: unknown[][] = []
    onClosed = (): void => {}
    webContents = { send: (...m: unknown[]) => void this.sent.push(m) }
    constructor() {
      windows.push(this)
    }
    on(_event: string, cb: () => void): void {
      this.onClosed = cb
    }
    close(): void {
      this.gone = true
      this.onClosed()
    }
    isDestroyed = (): boolean => this.gone
    showInactive = (): void => void (this.shown = true)
    hide = (): void => void (this.shown = false)
    setIgnoreMouseEvents = vi.fn()
    setAlwaysOnTop = vi.fn()
    setBounds = vi.fn()
    loadFile = vi.fn(async () => {})
  }
  const display = { id: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 } }
  return {
    BrowserWindow,
    desktopCapturer: { getSources: async () => sources.list },
    globalShortcut: {
      register: (k: string, cb: () => void) => k !== 'F6' && Boolean(shortcuts.set(k, cb)),
      unregister: (k: string) => shortcuts.delete(k)
    },
    screen: { getPrimaryDisplay: () => display, getAllDisplays: () => [display] }
  }
})
vi.mock('@electron-toolkit/utils', () => ({ is: { dev: false } }))
vi.mock('../../src/main/youtube', () => ({ guardWindow: () => {} }))
const { createOverlay, places } = await import('../../src/main/overlay')

const make = (
  automatic = true
): {
  call: (channel: string, arg?: unknown) => Promise<unknown>
  overlay: ReturnType<typeof createOverlay>
  reader: { read: ReturnType<typeof vi.fn>; close: ReturnType<typeof vi.fn> }
} => {
  const handlers = new Map<string, (e: unknown, arg: unknown) => unknown>()
  const reader = { read: vi.fn(async () => 'LS-1'), close: vi.fn() }
  const overlay = createOverlay({
    getMain: () => null,
    isAutomatic: async () => automatic,
    getFaces: async () => [],
    openTextReader: () => reader
  })
  overlay.register({ handle: (channel, cb) => void handlers.set(channel, cb as never) })
  return { overlay, reader, call: async (channel, arg) => handlers.get(channel)?.({}, arg) }
}
const game = [{ name: 'Arknights', id: 'window:1' }]
beforeEach(() => {
  vi.useFakeTimers()
  windows.length = 0
  shortcuts.clear()
  sources.list = []
})
afterEach(() => vi.useRealTimers())

it('stands at both sides of every display, always inside it', () => {
  const displays = [
    { x: 0, y: 0, width: 1920, height: 1080 },
    { x: 1920, y: 4, width: 1280, height: 600 }
  ]
  const spots = places(displays)
  expect(spots).toHaveLength(4)
  spots.forEach((s, i) => {
    const d = displays[i >> 1]
    expect(s.x).toBeGreaterThanOrEqual(d.x)
    expect(s.y).toBeGreaterThanOrEqual(d.y)
    expect(s.x + s.width).toBeLessThanOrEqual(d.x + d.width)
    expect(s.y + s.height).toBeLessThanOrEqual(d.y + d.height)
  })
})

it('opens and closes with the game, and stays closed when it was closed by hand', async () => {
  const { overlay, call } = make()
  const end = overlay.watch()
  await vi.advanceTimersByTimeAsync(6000)
  expect(windows).toHaveLength(0)
  sources.list = game
  await vi.advanceTimersByTimeAsync(5000)
  expect(windows).toHaveLength(1)
  // it waits out of sight
  expect(windows[0].shown).toBe(false)
  expect(shortcuts.size).toBe(0)
  await call('overlay:close')
  await vi.advanceTimersByTimeAsync(20_000)
  expect(windows).toHaveLength(1)
  // the game is opened again
  sources.list = []
  await vi.advanceTimersByTimeAsync(20_000)
  sources.list = game
  await vi.advanceTimersByTimeAsync(5000)
  expect(windows).toHaveLength(2)
  sources.list = []
  await vi.advanceTimersByTimeAsync(5000)
  expect(windows[1].gone).toBe(false)
  await vi.advanceTimersByTimeAsync(10_000)
  expect(windows[1].gone).toBe(true)
  end()
  sources.list = game
  await vi.advanceTimersByTimeAsync(20_000)
  expect(windows).toHaveLength(2)
})

it('does not open by itself when that is off', async () => {
  const { overlay } = make(false)
  sources.list = game
  overlay.watch()
  await vi.advanceTimersByTimeAsync(20_000)
  expect(windows).toHaveLength(0)
})

it('takes the keys only while there is something to show', async () => {
  const { call, reader } = make()
  await call('overlay:open', { stageId: null, squadId: null })
  await call('overlay:show', true)
  expect(windows[0].shown).toBe(true)
  expect([...shortcuts.keys()]).toEqual(['F7', 'F8', 'F9'])
  expect(windows[0].sent).toContainEqual(['overlay:taken', 'F6'])
  shortcuts.get('F8')?.()
  expect(windows[0].shown).toBe(false)
  // hidden by hand: another stage does not bring it back
  await call('overlay:show', false)
  expect(shortcuts.size).toBe(0)
  await call('overlay:show', true)
  expect(windows[0].shown).toBe(false)
  shortcuts.get('F8')?.()
  expect(windows[0].shown).toBe(true)

  expect(await call('overlay:readText', { w: 1, h: 1, px: new Uint8Array(1) })).toBe('LS-1')
  await expect(call('overlay:readText', { w: 9, h: 9, px: new Uint8Array(1) })).rejects.toThrow()
  await expect(call('overlay:open', { stageId: '../x', squadId: null })).rejects.toThrow()
  await call('overlay:close')
  expect(reader.close).toHaveBeenCalled()
  expect(shortcuts.size).toBe(0)
  expect(await call('overlay:isOpen')).toBe(false)
})
