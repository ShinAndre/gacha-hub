// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Looks } from '../../src/renderer/src/components/Looks'

/** Pictures asked for before they are shown, in order. */
let asked: { src: string; onload: () => void; onerror: () => void }[] = []
beforeEach(() => {
  asked = []
  vi.stubGlobal(
    'Image',
    class {
      constructor() {
        asked.push(this as never)
      }
    }
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const looks = [1, 2, 3].map((n) => ({
  name: `Ascension ${n}`,
  picture: `https://x/${n}.png`,
  small: `https://x/${n}s.png`
}))
const mount = (): ReturnType<typeof vi.fn> => {
  const onPick = vi.fn()
  render(<Looks looks={looks} picked={looks[0].picture} onPick={onPick} />)
  // all of them in advance
  expect(asked.map((i) => /src=.*%2F(\d)\.png/.exec(i.src)?.[1])).toEqual(['1', '2', '3'])
  asked = []
  return onPick
}
const click = (name: string): void => void fireEvent.click(screen.getByRole('button', { name }))

it('shows the figure picked once it has arrived, and only the last one', () => {
  const onPick = mount()
  expect(screen.getByRole('button', { name: 'Ascension 1' }).getAttribute('aria-pressed')).toBe(
    'true'
  )
  click('Ascension 2')
  expect(screen.getByRole('status').textContent).toBe('Downloading Ascension 2…')
  click('Ascension 3')
  act(() => asked[0].onload())
  expect(onPick).not.toHaveBeenCalled()
  act(() => asked[1].onload())
  expect(onPick.mock.calls).toEqual([['https://x/3.png']])
  expect(screen.getByRole('status').textContent).toBe('')
})

it('says when a figure does not arrive, and tries again', () => {
  const onPick = mount()
  click('Ascension 2')
  act(() => asked[0].onerror())
  expect(screen.getByRole('status').textContent).toMatch(/Ascension 2 did not arrive/)
  click('Ascension 2')
  act(() => asked[1].onload())
  expect(onPick).toHaveBeenCalledOnce()
})
