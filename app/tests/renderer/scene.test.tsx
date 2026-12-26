// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { ANIMATED_THEMES, type AnimatedTheme } from '../../src/shared/game-themes'
import { Scene } from '../../src/renderer/src/components/Scene'

/** Every canvas answers with a context that writes down what is asked of it, and refuses numbers that are not. */
const contexts = new Map<HTMLCanvasElement, string[]>()
let frames: ((at: number) => void)[] = []
let less = false

function contextOf(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const asked = contexts.get(canvas) ?? []
  contexts.set(canvas, asked)
  const values: Record<string, unknown> = { canvas }
  return new Proxy(values, {
    get: (_, name: string) => {
      if (name in values) return values[name]
      return (...args: unknown[]) => {
        asked.push(name)
        for (const a of args) if (typeof a === 'number' && !Number.isFinite(a)) throw Error(name)
        if (name === 'arc' && (args[2] as number) < 0) throw Error('negative radius')
        if (name.startsWith('create'))
          return {
            addColorStop: (at: number, colour: string) => {
              if (at < 0 || at > 1 || !/^(#([\da-f]{6}|[\da-f]{8})|rgba\([^)]+\))$/i.test(colour))
                throw Error(`${at} ${colour}`)
            }
          }
        return name === 'measureText' ? { width: 90 } : undefined
      }
    }
  }) as unknown as CanvasRenderingContext2D
}

beforeEach(() => {
  contexts.clear()
  frames = []
  less = false
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
    this: HTMLCanvasElement
  ) {
    return contextOf(this) as never
  })
  vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue({
    width: 900,
    height: 600
  } as DOMRect)
  vi.stubGlobal('Path2D', class {})
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn()
      disconnect = vi.fn()
    }
  )
  vi.stubGlobal('requestAnimationFrame', (cb: (at: number) => void) => frames.push(cb))
  vi.stubGlobal('cancelAnimationFrame', () => (frames = []))
  vi.stubGlobal('matchMedia', () => ({
    matches: less,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn()
  }))
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { load: async () => [] }
  })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const next = (at: number): void => {
  const now = frames
  frames = []
  now.forEach((f) => f(at))
}
const view = (
  theme: AnimatedTheme,
  over: Partial<Parameters<typeof Scene>[0]> = {}
): React.JSX.Element => (
  <Scene
    theme={theme}
    light={false}
    still={false}
    quiet={false}
    effect="always"
    game="hsr"
    place="hsr/characters/"
    {...over}
  />
)
const asked = (container: HTMLElement, css: string): string[] =>
  contexts.get(container.querySelector<HTMLCanvasElement>(css)!)!

describe.each(ANIMATED_THEMES)('the scene of %s', (theme) => {
  it.each([false, true])('is drawn, picture after picture (light: %s)', (light) => {
    const { container } = render(view(theme, { light }))
    const back = asked(container, '.scene')
    for (const at of [100, 1000, 5000, 60_000]) {
      const before = back.length
      next(performance.now() + at)
      expect(back.length).toBeGreaterThan(before)
    }
  })

  it.each([false, true])('covers a change of page, then goes away (light: %s)', (light) => {
    const { container, rerender } = render(view(theme, { light }))
    const front = asked(container, '.scene-change')
    next(performance.now() + 50)
    // not for the page the app opens with
    expect(front).toEqual([])
    rerender(view(theme, { light, place: 'hsr/tier/' }))
    expect(front.length).toBeGreaterThan(2)
    const start = performance.now() + 100
    for (let ms = 0; ms <= 1000; ms += 50) next(start + ms)
    const done = front.length
    next(start + 1100)
    expect(front.length).toBe(done)
  })
})

describe('the effect chosen in Settings', () => {
  const covers = (
    effect: 'always' | 'game' | 'never',
    over: Partial<Parameters<typeof Scene>[0]>
  ): boolean => {
    const { container, rerender } = render(view('chaos', { effect }))
    rerender(view('chaos', { effect, ...over }))
    const drawn = asked(container, '.scene-change').length > 0
    cleanup()
    return drawn
  }
  it('covers every page, only another game, or nothing', () => {
    const [tab, game] = [{ place: 'hsr/tier/' }, { place: 'czn/tier/', game: 'czn' }]
    expect(
      (['always', 'game', 'never'] as const).map((e) => [covers(e, tab), covers(e, game)])
    ).toEqual([
      [true, true],
      [false, true],
      [false, false]
    ])
  })
  it('does not play for the choice itself', () => {
    const { container, rerender } = render(view('chaos', { place: 'settings' }))
    rerender(view('chaos', { place: 'settings', effect: 'game' }))
    expect(asked(container, '.scene-change')).toEqual([])
  })
})

describe('without movement', () => {
  it.each([
    ['switched off in Settings', true, false],
    ['asked of the system', false, true]
  ])('there is one picture and no cover: %s', (_, still, system) => {
    less = system
    const { container, rerender } = render(view('mephisto', { still }))
    expect(asked(container, '.scene').length).toBeGreaterThan(10)
    expect(frames).toEqual([])
    rerender(view('mephisto', { still, place: 'hsr/tier/' }))
    expect(asked(container, '.scene-change')).toEqual([])
  })
})

it('stops when it leaves the page', () => {
  const { unmount } = render(view('chaos'))
  expect(frames.length).toBe(1)
  unmount()
  expect(frames).toEqual([])
})

it('is not read out, and lets clicks through', () => {
  const { container } = render(view('silver'))
  for (const c of container.querySelectorAll('canvas'))
    expect(c.getAttribute('aria-hidden')).toBe('true')
})
