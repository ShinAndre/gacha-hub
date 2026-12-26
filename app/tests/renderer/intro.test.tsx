// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Intro } from '../../src/renderer/src/components/Intro'
import { GameIcon } from '../../src/renderer/src/components/GameIcon'
import {
  GAME_ART,
  GAME_EMBLEMS,
  GAME_ICONS,
  VOICES
} from '../../src/renderer/src/components/gameIcons'
import { TITLES } from '../../src/renderer/src/components/introTitles'
import { GAMES } from '../../src/shared/games'

const own = GAMES.map((g) => g.id).sort()
let time = 0
let less = false

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] })
  time = 0
  less = false
  vi.stubGlobal('matchMedia', () => ({ matches: less }))
  const pen = new Proxy({} as Record<string, unknown>, {
    get: (o, k: string) => o[k] ?? (() => {}),
    set: (o, k: string, v) => ((o[k] = v), true)
  })
  HTMLCanvasElement.prototype.getContext = (() => pen) as never
  HTMLImageElement.prototype.decode = async () => {}
  Element.prototype.animate = function () {
    return {
      get currentTime() {
        return time
      },
      finished: Promise.resolve(),
      cancel: () => {}
    } as unknown as Animation
  }
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  delete (Element.prototype as Partial<Element>).animate
})

const to = (ms: number): Promise<void> =>
  act(async () => {
    time = ms
    await vi.advanceTimersByTimeAsync(1300)
  })
const intro = (): Element | null => document.querySelector('.intro')

describe('animation of the start', () => {
  it('shows the logos of the games of the app and the title, then leaves the page alone', async () => {
    render(<Intro />)
    expect(document.documentElement.dataset.intro).toBe('')
    await to(2000)
    const shown = [...document.querySelectorAll<HTMLImageElement>('.intro-front img')]
    expect(shown.map((i) => i.getAttribute('src'))).toEqual(GAMES.map((g) => GAME_ICONS[g.id]))
    expect(document.querySelector('.intro-title')!.textContent).toMatch(/^gacha hub$/i)
    await to(5000)
    expect(intro()).toBeNull()
    expect(document.documentElement.dataset.intro).toBeUndefined()
  })

  it.each(own)('has letters, picture and colour of %s', async (id) => {
    const ids = Object.keys(TITLES)
    vi.spyOn(Math, 'random').mockReturnValue((ids.indexOf(id) + 0.5) / ids.length)
    render(<Intro />)
    await to(1800)
    const style = document.querySelector<HTMLElement>('.intro-title')!.style
    expect(style.fontFamily).toBe(TITLES[id].fontFamily.replace(/'/g, ''))
    expect(document.querySelector('.intro-art')!.getAttribute('src')).toBe(GAME_ART[id])
    const mark = document.querySelector('.intro-emblem')!
    expect(mark.getAttribute('src')).toBe(GAME_EMBLEMS[id])
    const root = document.querySelector<HTMLElement>('.intro')!
    expect(root.style.getPropertyValue('--accent')).toBe(GAMES.find((g) => g.id === id)!.color)
  })

  it.each([
    ['a click', () => fireEvent.click(intro()!)],
    ['a key', () => fireEvent.keyDown(document.body, { key: 'Escape' })]
  ])('%s ends it, and the page below does not get it', async (_n, skip) => {
    const page = vi.fn()
    document.body.addEventListener('keydown', page)
    render(<Intro />)
    await to(1000)
    skip()
    await act(async () => {})
    expect(intro()).toBeNull()
    expect(page).not.toHaveBeenCalled()
    fireEvent.keyDown(document.body, { key: 'a' })
    expect(page).toHaveBeenCalledTimes(1)
    document.body.removeEventListener('keydown', page)
  })

  it('says the name once, with the voice of the game, and be quiet when it is skipped', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockRejectedValue(new Error('none'))
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockReturnValue()
    vi.spyOn(Math, 'random').mockReturnValue(0)
    render(<Intro voice />)
    await to(1000)
    expect(play).not.toHaveBeenCalled()
    await to(1700)
    await to(2000)
    expect(play).toHaveBeenCalledTimes(1)
    const said = play.mock.contexts[0] as HTMLAudioElement
    expect(said.getAttribute('src')).toBe(VOICES[Object.keys(TITLES)[0]])
    fireEvent.click(intro()!)
    expect(pause).toHaveBeenCalled()
  })

  it('is silent when the voice is off', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
    render(<Intro />)
    await to(2000)
    expect(document.querySelector('.intro-title')).toBeTruthy()
    expect(play).not.toHaveBeenCalled()
  })

  it('is not played for who asked the system for less motion', async () => {
    less = true
    render(<Intro />)
    await act(async () => {})
    expect(intro()).toBeNull()
    expect(document.documentElement.dataset.intro).toBeUndefined()
  })

  it('has the letters of its titles in the app', () => {
    const css = readFileSync(join(__dirname, '../../src/renderer/src/components/intro.css'), 'utf8')
    const ours = Object.values(TITLES).flatMap((t) => /'([^']+)'/.exec(t.fontFamily)?.[1] ?? [])
    // Bahnschrift is only on Windows: that one has the letters of a theme after it
    expect(ours).toHaveLength(10)
    for (const name of ours.filter((n) => n !== 'Saira'))
      expect(css).toContain(`@fontsource/${name.toLowerCase().replace(/ /g, '-')}/latin-`)
  })
})

describe('logo of a game', () => {
  it('is a file of the app for each of its own games', () => {
    expect(Object.keys(GAME_ICONS).sort()).toEqual(own)
    expect(Object.keys(TITLES).sort()).toEqual(own)
    expect(Object.keys(GAME_ART).sort()).toEqual(own)
    expect(Object.keys(GAME_EMBLEMS).sort()).toEqual(own)
    expect(Object.keys(VOICES).sort()).toEqual(own)
  })
  it('of an added game comes from gacha.gg, and is its initials when there is none', () => {
    const { container } = render(<GameIcon id="x-blue-archive" name="Blue Archive" />)
    const img = container.querySelector('img')!
    expect(decodeURIComponent(img.src)).toContain('gacha.gg/img/games/blue-archive-icon.webp')
    fireEvent.error(img)
    expect(decodeURIComponent(img.src)).toContain('>BA</text>')
    expect(screen.queryByRole('img')).toBeNull()
  })
})
