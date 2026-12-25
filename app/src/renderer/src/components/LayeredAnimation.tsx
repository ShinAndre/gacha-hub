import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { layeredPainter, loadSounds, readLayers, startSounds } from './layeredClip'
import { useSilence } from './musicContext'

/** How long the video waits for its sounds: without them it is still worth seeing. */
const SOUNDS_WAIT = 8_000

/** An animation of Saigo No Dante with its sounds, once. The music is silent meanwhile. */
export function LayeredAnimation({
  url,
  label,
  onEnd
}: {
  url: string
  label: string
  onEnd: () => void
}): React.JSX.Element {
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const canvas = useRef<HTMLCanvasElement>(null)
  const ended = useEffectEvent(() => onEnd())
  useSilence(state !== 'failed')
  useEffect(() => {
    const stop = new AbortController()
    const { signal } = stop
    const video = document.createElement('video')
    const audio = new AudioContext()
    let quiet = (): void => {}
    const failed = (e: unknown): void => {
      if (signal.aborted) return
      console.error('animation not played', e)
      quiet()
      setState('failed')
    }
    const play = async (): Promise<void> => {
      const answer = await fetch(url, { signal })
      if (!answer.ok) throw new Error(`HTTP ${answer.status}`)
      const clip = readLayers(await answer.json(), url)
      const paint = layeredPainter(canvas.current!, clip)
      video.crossOrigin = 'anonymous'
      video.muted = true
      video.playsInline = true
      video.preload = 'auto'
      const enough = new Promise((done, broken) => {
        video.addEventListener('canplaythrough', done, { once: true, signal })
        video.addEventListener('error', () => broken(video.error), { once: true, signal })
      })
      video.src = clip.video
      const waiting = new Promise<[]>((r) => setTimeout(() => r([]), SOUNDS_WAIT))
      const [sounds] = await Promise.all([
        Promise.race([loadSounds(audio, clip.sounds, signal), waiting]),
        enough
      ])
      if (signal.aborted) return
      const draw = (): void => {
        if (signal.aborted) return
        try {
          paint(video)
        } catch (e) {
          failed(e)
          return
        }
        video.requestVideoFrameCallback(draw)
      }
      video.requestVideoFrameCallback(draw)
      // the sounds follow the video, also when it stops to wait for the network
      video.addEventListener(
        'playing',
        () => {
          quiet()
          quiet = startSounds(audio, sounds, video.currentTime)
        },
        { signal }
      )
      video.addEventListener('waiting', () => quiet(), { signal })
      video.addEventListener('error', () => failed(video.error), { signal })
      video.addEventListener('ended', () => ended(), { signal })
      await video.play()
      setState('ready')
    }
    play().catch(failed)
    return () => {
      stop.abort()
      quiet()
      // a video that nobody sees goes on downloading
      video.removeAttribute('src')
      video.load()
      void audio.close()
    }
  }, [url])
  return (
    <>
      {state === 'loading' && <p role="status">Loading the animation…</p>}
      {state === 'failed' ? (
        <p role="status">The animation could not be played. Try again shortly.</p>
      ) : (
        <canvas ref={canvas} role="img" aria-label={`Animation: ${label}`} />
      )}
    </>
  )
}
