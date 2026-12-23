import { afterEach, describe, expect, it, vi } from 'vitest'
import { createBackend } from '../../src/main/backend'
import { registerHub } from '../../src/main/hub'
import type { Handlers } from '../../src/main/ipc'

afterEach(() => vi.restoreAllMocks())

const handlers = (over: Partial<Handlers> = {}): Handlers =>
  ({
    startupRefresh: vi.fn(async () => {}),
    getSettingsFile: async () => 'file',
    ...over
  }) as unknown as Handlers

describe('loading the code behind the page', () => {
  it('waits for the window, and happens once', async () => {
    let shown: () => void = () => {}
    const load = vi.fn(async () => handlers())
    const backend = createBackend(new Promise((r) => (shown = r)), load)
    const calls = [backend.get(), backend.get()]
    await new Promise((r) => setTimeout(r, 10))
    expect(load).not.toHaveBeenCalled()
    shown()
    expect(await calls[0]).toBe(await calls[1])
    await backend.get()
    expect(load).toHaveBeenCalledTimes(1)
  })
  it('is tried again after a failure: calls of the page answer as soon as it works', async () => {
    const load = vi.fn(async () => handlers()).mockRejectedValueOnce(new Error('EBUSY'))
    const backend = createBackend(Promise.resolve(), load)
    const answers = new Map<string, (event: never) => unknown>()
    registerHub({ handle: (name, answer) => void answers.set(name, answer) }, backend.get)
    const ask = (): unknown => answers.get('hub:getSettingsFile')!(null as never)
    await expect(ask()).rejects.toThrow('EBUSY')
    await expect(ask()).resolves.toBe('file')
  })
  it('the first download starts by itself once the code can be loaded, with no unhandled error', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const h = handlers()
    const load = vi
      .fn(async () => h)
      .mockRejectedValueOnce(new Error('a'))
      .mockRejectedValueOnce(new Error('b'))
    await createBackend(Promise.resolve(), load).start(1)
    expect(h.startupRefresh).toHaveBeenCalledTimes(1)
    expect(log).toHaveBeenCalledTimes(1)
  })
})
