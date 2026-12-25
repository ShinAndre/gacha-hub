// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { GuideSilence, MusicContext } from '../../src/renderer/src/components/musicContext'
import { StageVideos } from '../../src/renderer/src/components/StageVideos'
import type { StageVideo } from '../../src/shared/stage-videos'

const videos: StageVideo[] = [
  { id: 'one', by: 'KyoStinV', label: 'Low end squad', several: true },
  { id: 'two', by: 'Eckogen', label: 'Low rarity', several: false }
]
const state = { providerId: 'ak.videos', kind: 'videos', label: 'YouTube', state: 'fresh' }
const getVideoStart = vi.fn(async (): Promise<number | null> => 95)
const use = (answer: object): void => {
  window.hub = { getStageVideos: async () => answer, getVideoStart } as never
}
const src = (): string => document.querySelector('iframe')?.getAttribute('src') ?? ''
beforeEach(() => use({ state, data: videos }))
afterEach(() => {
  cleanup()
  getVideoStart.mockReset().mockResolvedValue(95)
})

it('plays the chosen guide from the moment the stage starts', async () => {
  render(<StageVideos stageId="s" />)
  await act(async () => {})
  expect(src()).toBe('')
  await act(async () => fireEvent.click(screen.getByText('KyoStinV: Low end squad')))
  expect(src()).toContain('/embed/one?')
  expect(src()).toContain('start=95')
  await act(async () => fireEvent.click(screen.getByText('Eckogen: Low rarity')))
  expect(src()).toContain('/embed/two?')
  expect(getVideoStart).toHaveBeenCalledTimes(1)
  fireEvent.click(screen.getByText('Stop'))
  expect(src()).toBe('')
})

it('starts by itself in its own window, and says when the moment is not known', async () => {
  getVideoStart.mockResolvedValue(null)
  render(<StageVideos stageId="s" auto />)
  await act(async () => {})
  expect(src()).toContain('/embed/one?')
  expect(screen.getByText(/shows several stages/)).toBeTruthy()
})

it('says when there is no guide, and is not there when the source is off', async () => {
  use({ state, data: [] })
  render(<StageVideos stageId="s" />)
  expect(await screen.findByText(/Neither KyoStinV nor Eckogen/)).toBeTruthy()
  cleanup()
  use({ state: { ...state, state: 'error', errorCode: 'disabled' }, data: null })
  const { container } = render(<StageVideos stageId="s" />)
  await act(async () => {})
  expect(container.textContent).toBe('')
})

it('the music of the app waits while the window of the guides is open', () => {
  const hold = vi.fn()
  let tell: (state: string) => void = () => {}
  window.overlay = {
    onGuide: (cb: typeof tell) => {
      tell = cb
      return () => {}
    }
  } as never
  render(
    <MusicContext value={{ player: { hold } } as never}>
      <GuideSilence />
    </MusicContext>
  )
  expect(hold).not.toHaveBeenCalled()
  act(() => tell('open'))
  expect(hold).toHaveBeenLastCalledWith(true)
  act(() => tell(''))
  expect(hold).toHaveBeenLastCalledWith(false)
  delete window.overlay
})
