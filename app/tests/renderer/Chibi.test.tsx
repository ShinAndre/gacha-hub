// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { GAMES } from '../../src/shared/games'
import { Chibi } from '../../src/renderer/src/components/Chibi'

afterEach(cleanup)

it('every game has a character of its own', () => {
  const names = GAMES.map((g) => {
    const { container } = render(<Chibi game={g.id} walking />)
    return container.querySelector('.chibi')?.getAttribute('data-character-name')
  })
  expect(names.every(Boolean)).toBe(true)
  expect(new Set(names).size).toBe(GAMES.length)
})
