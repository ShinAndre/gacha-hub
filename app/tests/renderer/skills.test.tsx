// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { SkillsView } from '../../src/renderer/src/components/SkillsView'
import { ClipSettings } from '../../src/renderer/src/components/ClipSettings'
import { applySource } from '../../src/renderer/src/store'
import type { SkillEntry } from '../../src/shared/skills'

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
  openExternal: vi.fn(async () => {}),
  getClipProgress: vi.fn(async () => ({ done: 2, total: 2, failed: 1 })),
  onClips: vi.fn(() => () => {})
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

it('the official video starts only when asked, and a character without anything has no section', () => {
  const { container, rerender } = render(
    <SkillsView entry={{ name: 'Mi Fu', url: '', skills: [], video: 'abcdefghijk' }} />
  )
  expect(container.querySelector('iframe')).toBeNull()
  press('Play the official video')
  expect(container.querySelector('iframe')?.src).toMatch(
    /^https:\/\/www\.youtube-nocookie\.com\/embed\/abcdefghijk\?/
  )
  rerender(<SkillsView entry={{ name: 'Mi Fu', url: '', skills: [] }} />)
  expect(container.textContent).toBe('')
})

it('the settings say how many there are and how much they weigh', async () => {
  applySource(
    { providerId: 'hsr.skills.hoyowiki', kind: 'skills', label: 'HoYoWiki', state: 'fresh' },
    { source: 'HoYoWiki', entries: [entry] }
  )
  const onUpdate = vi.fn(async () => true)
  render(<ClipSettings chosen={['hsr']} onUpdate={onUpdate} />)
  expect(
    screen.getByRole('checkbox', { name: 'Honkai Star Rail (3 animations, about 0.0 GB)' })
  ).toBeTruthy()
  fireEvent.click(screen.getByRole('checkbox', { name: 'Zenless Zone Zero' }))
  expect(onUpdate).toHaveBeenCalledWith({ skillClips: ['hsr', 'zzz'] })
  expect(await screen.findByText(/^1 of 2 downloaded\. The missing ones/)).toBeTruthy()
})
