import { describe, expect, it, vi } from 'vitest'
import { openExternalChecked, safeEmit } from '../../src/main/ipc'

describe('openExternalChecked', () => {
  it('rejects file://', async () => {
    const open = vi.fn()
    await expect(openExternalChecked('file:///c:/x', open)).rejects.toThrow()
    expect(open).not.toHaveBeenCalled()
  })
  it('rejects http and garbage', async () => {
    const open = vi.fn()
    await expect(openExternalChecked('http://a.b', open)).rejects.toThrow()
    await expect(openExternalChecked('nope', open)).rejects.toThrow()
    expect(open).not.toHaveBeenCalled()
  })
  it('accepts https', async () => {
    const open = vi.fn().mockResolvedValue(undefined)
    await openExternalChecked('https://hsr.hoyoverse.com/gift?code=A', open)
    expect(open).toHaveBeenCalledWith('https://hsr.hoyoverse.com/gift?code=A')
  })
})

describe('safeEmit', () => {
  it('swallows send errors', () => {
    expect(() =>
      safeEmit(() => {
        throw new Error('Object has been destroyed')
      })
    ).not.toThrow()
  })
})
