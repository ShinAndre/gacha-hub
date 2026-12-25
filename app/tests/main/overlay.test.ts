import { afterEach, beforeEach, expect, it, vi } from 'vitest'

interface Fake {
  options: object
  shown: boolean
  gone: boolean
  sent: unknown[][]
}
const { windows, shortcuts, sources } = vi.hoisted(() => ({
  windows: [] as Fake[],
  shortcuts: new Map<string, () => void>(),
  sources: { looks: 0, list: [] as { name: string; id: string }[] }
}))
vi.mock('electron', () => {
  class BrowserWindow implements Fake {
    shown = false
    gone = false
    sent: unknown[][] = []
    onClosed = (): void => {}
    webContents = { send: (...m: unknown[]) => void this.sent.push(m) }
    options: object
    constructor(options: object) {
      this.options = options
      windows.push(this)
    }
    on(event: string, cb: () => void): void {
      if (event === 'closed') this.onClosed = cb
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
    getBounds = (): object => ({ x: 12, y: 184, width: 340, height: 640 })
    loadFile = vi.fn(async () => {})
  }
  const display = { id: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 } }
  return {
    BrowserWindow,
    desktopCapturer: { getSources: async () => (sources.looks++, sources.list) },
    globalShortcut: {
      register: (k: string, cb: () => void) => k !== 'F6' && Boolean(shortcuts.set(k, cb)),
      unregister: (k: string) => shortcuts.delete(k)
    },
    screen: {
      getPrimaryDisplay: () => display,
      getAllDisplays: () => [display],
      getDisplayMatching: () => display
    }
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
    openTextReader: () => reader,
    openExternal: () => {}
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
  expect([...shortcuts.keys()]).toEqual(['F7', 'F8', 'F9', 'F10'])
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
  expect(await call('overlay:isOpen')).toBe('')
})

it('opens the video guides on the other side, and closes them with the same key or with the game', async () => {
  const { call } = make()
  // nothing is open to be beside
  await call('overlay:guide', 's1')
  expect(windows).toHaveLength(0)
  await call('overlay:open', { stageId: 's1', squadId: null })
  await call('overlay:show', true)
  shortcuts.get('F10')?.()
  expect(windows[0].sent).toContainEqual(['overlay:key', 'guide'])
  await call('overlay:guide', 's1')
  expect(windows[1].shown).toBe(true)
  expect(windows[1].options).toMatchObject({ x: 1920 - 500 - 12, y: 184 })
  await call('overlay:guide', 's1')
  expect(windows[1].gone).toBe(true)
  expect(windows).toHaveLength(2)
  await call('overlay:guide', 's1')
  await call('overlay:guide', 's2')
  expect(windows.map((w) => w.gone)).toEqual([false, true, true, false])
  await expect(call('overlay:guide', '../x')).rejects.toThrow()
  await call('overlay:close')
  expect(windows.every((w) => w.gone)).toBe(true)
})

it('keeps the cards of another game open, without ever looking for a window', async () => {
  const { overlay, call } = make()
  const end = overlay.watch()
  await call('overlay:cards', 'lc')
  const looks = sources.looks
  expect(windows[0].options).toMatchObject({ focusable: false })
  expect(await call('overlay:isOpen')).toBe('lc')
  await call('overlay:show', true)
  sources.list = game
  await vi.advanceTimersByTimeAsync(60_000)
  expect(sources.looks).toBe(looks)
  expect(windows).toHaveLength(1)
  expect(windows[0].gone).toBe(false)
  // picked again: the same window, from the first character
  await call('overlay:cards', 'lc')
  expect(windows).toHaveLength(1)
  expect(windows[0].sent).toContainEqual(['overlay:key', 'team'])
  await call('overlay:cards', 'czn')
  expect(windows.map((w) => w.gone)).toEqual([true, false])
  // closing it says nothing about the help for Arknights
  await call('overlay:close')
  await vi.advanceTimersByTimeAsync(5000)
  expect(await call('overlay:isOpen')).toBe('ak')
  // games whose rules do not go with it
  for (const other of ['ef', 'ww', 'sp', 'ak', ''])
    await expect(call('overlay:cards', other)).rejects.toThrow()
  end()
})
