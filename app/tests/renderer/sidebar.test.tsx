// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { Sidebar } from '../../src/renderer/src/components/Sidebar'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('the game being shown stays in view: at the start, when it changes and when the list gets shorter', () => {
  let resized = (): void => {}
  const disconnect = vi.fn()
  vi.stubGlobal('ResizeObserver', function (this: object, run: () => void) {
    resized = run
    return Object.assign(this, { observe: run, disconnect })
  })
  const seen: (string | null)[] = []
  Element.prototype.scrollIntoView = function (this: Element) {
    seen.push(this.textContent)
  }
  const side = (current: 'czn' | 'hsr'): React.JSX.Element => (
    <Sidebar current={current} onSelect={() => {}} onSettings={() => {}} progress={null} />
  )
  const { rerender, unmount } = render(side('czn'))
  expect(seen).toEqual(['Chaos Zero Nightmare'])
  rerender(side('hsr'))
  expect(seen.at(-1)).toBe('Honkai Star Rail')
  resized()
  expect(seen).toHaveLength(3)
  unmount()
  expect(disconnect).toHaveBeenCalledTimes(2)
})
