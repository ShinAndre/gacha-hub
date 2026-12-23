import { expect, it, vi } from 'vitest'
import { followDisplay, windowSize } from '../../src/main/window-size'

it('opens at its own size on a normal screen', () => {
  expect(windowSize({ width: 1920, height: 1040 })).toEqual({
    width: 1280,
    height: 820,
    minWidth: 800,
    minHeight: 520
  })
})
it('stays inside a small or enlarged screen, its minimum included', () => {
  expect(windowSize({ width: 1093, height: 574 })).toEqual({
    width: 1093,
    height: 574,
    minWidth: 800,
    minHeight: 520
  })
  expect(windowSize({ width: 683, height: 344 })).toEqual({
    width: 683,
    height: 344,
    minWidth: 683,
    minHeight: 344
  })
})
it('the minimum follows the screen the window is on, until it is closed', () => {
  const listeners = new Map<string, () => void>()
  const on = (name: string, listener: () => void): void => void listeners.set(name, listener)
  let free = { width: 1920, height: 1040 }
  const win = {
    on,
    once: on,
    getBounds: () => ({ x: 0, y: 0, width: 900, height: 600 }),
    setMinimumSize: vi.fn()
  }
  const screen = {
    on,
    removeListener: vi.fn((name: string) => void listeners.delete(name)),
    getDisplayMatching: () => ({ workArea: free })
  }
  followDisplay(win, screen)
  free = { width: 683, height: 344 }
  listeners.get('moved')!()
  expect(win.setMinimumSize).toHaveBeenLastCalledWith(683, 344)
  free = { width: 1366, height: 728 }
  listeners.get('display-metrics-changed')!()
  expect(win.setMinimumSize).toHaveBeenLastCalledWith(800, 520)
  listeners.get('closed')!()
  expect(listeners.has('display-metrics-changed')).toBe(false)
})
