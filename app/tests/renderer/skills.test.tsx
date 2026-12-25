// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { SkillsView } from '../../src/renderer/src/components/SkillsView'
import type { SkillEntry, SkillVideo } from '../../src/shared/skills'

const clip = (n: string): string => `https://act.test/${n}.gif`
const entry: SkillEntry = {
  name: 'Kafka',
  url: 'https://wiki.hoyolab.com/pc/hsr/entry/29',
  skills: [
    { name: 'Hit', type: 'Basic ATK', text: 'One.\nTwo.', clips: [{ url: clip('hit') }] },
    { name: 'Always', type: 'Talent', text: 'Passive.', clips: [] },
    {
      name: 'Boom',
      type: 'Ultimate',
      text: 'Big.',
      clips: [{ url: clip('a'), note: 'First' }, { url: clip('b') }]
    }
  ]
}
const hub = {
  openExternal: vi.fn(async () => {})
}
beforeEach(() => {
  window.hub = hub as unknown as typeof window.hub
})
afterEach(cleanup)
const press = (name: string | RegExp): void => {
  fireEvent.click(screen.getByRole('button', { name }))
}
const playing = (): string | null =>
  screen.queryByRole('img')?.getAttribute('src')?.split('src=')[1] ?? null

it('nothing is downloaded until a skill is picked, which plays it', () => {
  render(<SkillsView entry={entry} />)
  expect(screen.getByRole('heading', { name: 'Hit' })).toBeTruthy()
  expect(screen.getByText('Two.')).toBeTruthy()
  expect(playing()).toBeNull()

  press(/Boom/)
  expect(playing()).toBe(encodeURIComponent(clip('a')))
  expect(screen.getByText('Loading the animation…')).toBeTruthy()
  fireEvent.load(screen.getByRole('img'))
  expect(screen.queryByText('Loading the animation…')).toBeNull()
  press('2')
  expect(playing()).toBe(encodeURIComponent(clip('b')))
  press('Stop')
  expect(playing()).toBeNull()

  press(/Always/)
  expect(screen.getByText('The source has no animation of this skill.')).toBeTruthy()
  press('Open on HoYoWiki')
  expect(hub.openExternal).toHaveBeenCalledWith(entry.url)
})

it('says when an animation cannot be downloaded', () => {
  render(<SkillsView entry={entry} />)
  press('Play the animation')
  fireEvent.error(screen.getByRole('img'))
  expect(screen.getByText(/could not be downloaded/)).toBeTruthy()
})

const video = (id: string, more = {}): SkillVideo => ({
  id,
  by: 'Someone',
  official: false,
  ...more
})
const say = (container: HTMLElement, event: string, info: number): void =>
  act(() => {
    window.dispatchEvent(
      new MessageEvent('message', {
        data: JSON.stringify({ event, info }),
        origin: 'https://www.youtube-nocookie.com',
        source: container.querySelector('iframe')!.contentWindow
      })
    )
  })

it('a video starts only when asked, at its part, and goes back to the button at the end', () => {
  const videos = [
    video('abcdefghijk', { official: true }),
    video('bbbbbbbbbbb', { start: 90, end: 120 })
  ]
  const { container, rerender } = render(
    <SkillsView entry={{ name: 'Mi Fu', url: '', skills: [], videos }} />
  )
  const src = (): string | undefined => container.querySelector('iframe')?.src
  expect(src()).toBeUndefined()
  press('Play the official video')
  expect(src()).toMatch(/^https:\/\/www\.youtube-nocookie\.com\/embed\/abcdefghijk\?/)
  press('Another video')
  expect(src()).toMatch(/bbbbbbbbbbb\?.*start=90&end=120/)
  expect(screen.getByText('Video by Someone, played from YouTube.')).toBeTruthy()
  say(container, 'onStateChange', 0)
  expect(src()).toBeUndefined()
  press('Play the video')
  rerender(<SkillsView entry={{ name: 'Mi Fu', url: '', skills: [] }} />)
  expect(container.textContent).toBe('')
})

it('a video that cannot be played here leaves its place to the next one', () => {
  const videos = [video('abcdefghijk'), video('bbbbbbbbbbb')]
  const { container } = render(<SkillsView entry={{ name: 'X', url: '', skills: [], videos }} />)
  press('Play the video')
  say(container, 'onError', 150)
  expect(container.querySelector('iframe')!.src).toContain('bbbbbbbbbbb')
  expect(screen.queryByText('Another video')).toBeNull()
  say(container, 'onError', 100)
  expect(screen.getByText('The video can no longer be played here.')).toBeTruthy()
})

it('without an answer, or offline, it says so and can be tried again', () => {
  vi.useFakeTimers()
  const { container } = render(
    <SkillsView entry={{ name: 'X', url: '', skills: [], videos: [video('abcdefghijk')] }} />
  )
  const frame = (): Element | null => container.querySelector('iframe')
  press('Play the video')
  act(() => void vi.advanceTimersByTime(15_000))
  expect(frame()).toBeNull()
  expect(screen.getByRole('alert').textContent).toMatch('not responding')
  press('Play the video')
  expect(screen.queryByRole('alert')).toBeNull()
  say(container, 'onReady', 0)
  act(() => void vi.advanceTimersByTime(60_000))
  expect(frame()).not.toBeNull()
  say(container, 'onError', 5)
  expect(screen.getByRole('alert').textContent).toMatch('could not play')
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  press('Play the video')
  expect(frame()).toBeNull()
  expect(screen.getByRole('alert').textContent).toMatch('offline')
  online.mockRestore()
  vi.useRealTimers()
})

it('a new list does not change what is being watched; Play and Stop keep the keyboard', () => {
  const [a, b] = [video('aaaaaaaaaaa'), video('bbbbbbbbbbb')]
  const of = (...videos: SkillVideo[]): React.JSX.Element => (
    <SkillsView entry={{ name: 'X', url: '', skills: [], videos }} />
  )
  const { container, rerender } = render(of(a))
  screen.getByRole('button', { name: 'Play the video' }).focus()
  press('Play the video')
  expect(document.activeElement?.textContent).toBe('Stop')
  rerender(of(b, a))
  expect(container.querySelector('iframe')!.src).toContain('aaaaaaaaaaa')
  press('Stop')
  expect(document.activeElement?.textContent).toBe('Play the video')
})

it('leaving an animation stops its download, and a new list keeps the chosen skill', () => {
  const { rerender } = render(<SkillsView entry={entry} />)
  press(/Boom/)
  const img = screen.getByRole<HTMLImageElement>('img')
  rerender(<SkillsView entry={{ ...entry, skills: entry.skills.slice(1) }} />)
  expect(screen.getByRole('heading', { name: 'Boom' })).toBeTruthy()
  expect(screen.getByRole('img')).toBe(img)
  press('Stop')
  expect(img.getAttribute('src')).toBe('')
})

it('an animation in layers says who made it, and its button goes to its page', () => {
  const page = 'https://saigo-no-dante.com/en/motion/skills/watch?skill=id10216~1021601'
  const layered = {
    ...entry,
    skills: [
      { ...entry.skills[0], url: page, clips: [{ url: 'https://assets.test/x/layers.json' }] }
    ]
  }
  render(<SkillsView entry={layered} />)
  expect(screen.getByText(/Animation by Saigo No Dante, a fan site/)).toBeTruthy()
  press('Open on Saigo No Dante')
  expect(hub.openExternal).toHaveBeenCalledWith(page)
})

it('animations of the official site: no column for icons, upright ones have more room, videos after them', () => {
  const url = 'https://wutheringwaves.kurogames.com/en/main/news/detail/1'
  const skills = [{ name: 'Forte Circuit', type: '', text: '', clips: [{ url: clip('forte') }] }]
  const { container } = render(
    <SkillsView entry={{ name: 'Lily', url, skills, videos: [video('aaaaaaaaaaa')] }} />
  )
  expect(container.querySelector('.skills-list i, .skills-list img')).toBeNull()
  expect(screen.getByRole('button', { name: 'Open on the official site' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: 'Skills in combat' })).toBeTruthy()
  press('Play the animation')
  const img = screen.getByRole<HTMLImageElement>('img')
  Object.defineProperties(img, { naturalWidth: { value: 1080 }, naturalHeight: { value: 1920 } })
  fireEvent.load(img)
  expect(img.dataset.tall).toBe('true')
})
