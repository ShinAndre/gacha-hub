import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { loadSounds, readLayers, startSounds } from '../../src/renderer/src/components/layeredClip'

const at = 'https://assets.saigo-no-dante.com/clips/x/layers.json'
const real = JSON.parse(
  readFileSync(join(__dirname, '../../fixtures/lc/layers.json'), 'utf8')
) as Record<string, unknown> & { video: Record<string, unknown> }

describe('readLayers', () => {
  it('reads a real one: video next to it, sounds from the root, frames as seconds', () => {
    const clip = readLayers(real, at)
    expect(clip.video).toMatch(/^https:\/\/assets\.saigo-no-dante\.com\/clips\/x\/.+\.mp4/)
    expect(clip.width).toBeGreaterThan(0)
    expect(clip.sounds.length).toBeGreaterThan(0)
    for (const s of clip.sounds)
      for (const f of s.files)
        expect(f).toMatch(/^https:\/\/assets\.saigo-no-dante\.com\/(?!clips)/)
  })
  it('refuses one made in another way, or whose video is on another site', () => {
    expect(() => readLayers(null, at)).toThrow('another way')
    expect(() => readLayers({ ...real, layers: [{}] }, at)).toThrow('another way')
    const video = { ...real.video, file: 'https://evil.test/a.mp4' }
    expect(() => readLayers({ ...real, video }, at)).toThrow('somewhere else')
  })
})

const sound = { start: 1, files: ['https://a.test/1.ogg'], mix: [[0, 0.5, 1]] as never }

it('a sound that is not there is left out, and one heard twice is downloaded once', async () => {
  const fetched = vi.fn(async (url: string) =>
    url.endsWith('gone') ? new Response(null, { status: 404 }) : new Response('x')
  )
  vi.stubGlobal('fetch', fetched)
  const audio = { decodeAudioData: async () => ({ duration: 2 }) } as unknown as BaseAudioContext
  const gone = { ...sound, files: ['https://a.test/gone'] }
  const all = await loadSounds(audio, [sound, sound, gone], new AbortController().signal)
  expect(all).toHaveLength(2)
  expect(fetched).toHaveBeenCalledTimes(2)
  vi.unstubAllGlobals()
})

it('sounds start with the video, from the middle too, and stop', () => {
  const start = vi.fn()
  const stop = vi.fn()
  const node = (): object => ({ connect: vi.fn(), disconnect: vi.fn() })
  const audio = {
    currentTime: 10,
    destination: {},
    createBufferSource: () => ({ ...node(), start, stop }),
    createChannelSplitter: node,
    createChannelMerger: node,
    createGain: () => ({
      ...node(),
      gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() }
    })
  } as unknown as AudioContext
  const loaded = [{ sound, buffer: { duration: 2, numberOfChannels: 1 } as AudioBuffer }]
  startSounds(audio, loaded, 0)()
  expect(start).toHaveBeenLastCalledWith(11, 0)
  expect(stop).toHaveBeenCalledOnce()
  startSounds(audio, loaded, 1.5)
  expect(start).toHaveBeenLastCalledWith(10, 0.5)
  start.mockClear()
  startSounds(audio, loaded, 5)
  expect(start).not.toHaveBeenCalled()
})
