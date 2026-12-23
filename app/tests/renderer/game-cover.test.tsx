// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { GameCover } from '../../src/renderer/src/components/GameCover'
import { GameIcon } from '../../src/renderer/src/components/GameIcon'
import { GAME_ART, GAME_COVERS } from '../../src/renderer/src/components/gameIcons'
import type { GameId } from '../../src/shared/types'

afterEach(cleanup)
const cover = (): HTMLImageElement | null => document.querySelector('.game-cover')
const src = (): string => decodeURIComponent(cover()?.getAttribute('src') ?? '')

it('a game of the app has its illustration, shown once it is loaded', () => {
  render(<GameCover id="hsr" />)
  expect(cover()?.getAttribute('src')).toBe(GAME_ART.hsr)
  expect(cover()?.getAttribute('alt')).toBe('')
  expect(cover()?.hasAttribute('data-shown')).toBe(false)
  fireEvent.load(cover()!)
  expect(cover()?.hasAttribute('data-shown')).toBe(true)
})

it('an added game tries its large picture, then the blurred banner, then has none', () => {
  render(<GameCover id={'x-some-game' as GameId} />)
  expect(src()).toContain('/img/games/some-game-hero.webp')
  expect(cover()?.hasAttribute('data-banner')).toBe(false)
  fireEvent.error(cover()!)
  expect(src()).toContain('/img/games/some-game-banner.webp')
  expect(cover()?.hasAttribute('data-banner')).toBe(true)
  fireEvent.error(cover()!)
  expect(cover()).toBeNull()
})

it('OUTERPLANE has a file of the app', () => {
  render(<GameCover id={'x-outerplane' as GameId} />)
  expect(cover()?.getAttribute('src')).toBe(GAME_COVERS['x-outerplane'])
})

it('the logo of an added game that did not load is asked for again, not for ever', () => {
  vi.useFakeTimers()
  const { container } = render(<GameIcon id={'x-some-game' as GameId} name="Some Game" />)
  const img = container.querySelector('img')!
  const remote = img.getAttribute('src')
  for (let i = 0; i < 4; i++) {
    expect(img.getAttribute('src')).toBe(remote)
    fireEvent.error(img)
    expect(img.getAttribute('src')).not.toBe(remote)
    act(() => void vi.advanceTimersByTime(30_000))
  }
  expect(img.getAttribute('src')).not.toBe(remote)
  vi.useRealTimers()
})

it('behind the page of a character there is the character, and the cover when it does not load', () => {
  const character = {
    id: 'a',
    game: 'x-outerplane' as GameId,
    name: 'A',
    rarity: 0,
    icon: 'https://www.gacha.gg/a-icon.webp',
    art: 'https://www.gacha.gg/a-card.webp',
    portrait: 'https://www.gacha.gg/a-full.webp'
  }
  render(<GameCover id="hsr" character={character} />)
  expect(src()).toContain('a-full.webp')
  expect(cover()?.hasAttribute('data-figure')).toBe(true)
  fireEvent.error(cover()!)
  expect(src()).toContain('a-card.webp')
  fireEvent.error(cover()!)
  expect(cover()?.getAttribute('src')).toBe(GAME_ART.hsr)
  expect(cover()?.hasAttribute('data-figure')).toBe(false)
})
