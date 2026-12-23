import { expect, it, vi } from 'vitest'
import { onlyInstance } from '../../src/main/one-instance'

const setup = (first: boolean, win: object | null): { app: object; second: () => void; close: () => void; calls: string[]; ok: boolean } => {
  const calls: string[] = []
  const listeners = new Map<string, () => void>()
  const app = {
    requestSingleInstanceLock: () => first,
    exit: () => calls.push('exit'),
    relaunch: (o?: object) => calls.push(`relaunch ${JSON.stringify(o)}`),
    on: (name: string, listener: () => void) => listeners.set(name, listener)
  }
  const window = win && {
    isMinimized: () => false,
    ...win,
    restore: () => calls.push('restore'),
    show: () => calls.push('show'),
    focus: () => calls.push('focus')
  }
  const ok = onlyInstance(app as never, () => window as never)
  return { app, second: () => listeners.get('second-instance')!(), close: () => listeners.get('window-all-closed')!(), calls, ok }
}

it('a second start leaves at once', () => {
  const { ok, calls } = setup(false, null)
  expect(ok).toBe(false)
  expect(calls).toEqual(['exit'])
})
it('and brings the first window forward', () => {
  const plain = setup(true, {})
  plain.second()
  expect(plain.ok).toBe(true)
  expect(plain.calls).toEqual(['show', 'focus'])
  const minimized = setup(true, { isMinimized: () => true })
  minimized.second()
  expect(minimized.calls).toEqual(['restore', 'show', 'focus'])
})
it('asked for again while it is closing, the app starts again, from the portable file when it is one', () => {
  const a = setup(true, null)
  a.close()
  a.second()
  a.second()
  expect(a.calls).toEqual(['relaunch undefined'])
  vi.stubEnv('PORTABLE_EXECUTABLE_FILE', 'D:\\Gacha Hub.exe')
  const b = setup(true, null)
  b.close()
  b.second()
  vi.unstubAllEnvs()
  expect(b.calls).toEqual(['relaunch {"execPath":"D:\\\\Gacha Hub.exe"}'])
})
it('asked for again before its window is there, it only goes on starting', () => {
  const { second, calls } = setup(true, null)
  second()
  expect(calls).toEqual([])
})
