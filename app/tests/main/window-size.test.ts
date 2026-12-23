import { expect, it } from 'vitest'
import { windowSize } from '../../src/main/window-size'

it('opens at its own size on a normal screen', () => {
  expect(windowSize({ width: 1920, height: 1040 })).toEqual({ width: 1280, height: 820, minWidth: 800, minHeight: 520 })
})
it('stays inside a small or enlarged screen, its minimum included', () => {
  expect(windowSize({ width: 1093, height: 574 })).toEqual({ width: 1093, height: 574, minWidth: 800, minHeight: 520 })
  expect(windowSize({ width: 683, height: 344 })).toEqual({ width: 683, height: 344, minWidth: 683, minHeight: 344 })
})
