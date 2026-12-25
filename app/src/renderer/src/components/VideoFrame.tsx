import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { SILENT } from './attempt'
import { TROUBLE } from './videoTrouble'
import { connect, STATE, YOUTUBE_ORIGIN, type FrameEvent } from './youtubeFrame'

/** Errors of the player about the video itself: wrong address, removed or private, not to be shown elsewhere. */
const GONE = new Set([2, 100, 101, 150])

/** One video of YouTube, playing from the start. */
export function VideoFrame({
  video,
  title,
  onEnd,
  onGone,
  onTrouble
}: {
  video: { id: string; start?: number; end?: number }
  title: string
  onEnd: () => void
  onGone: () => void
  onTrouble: (why: string) => void
}): React.JSX.Element {
  const frame = useRef<HTMLIFrameElement>(null)
  const [ready, setReady] = useState(false)
  const heard = useEffectEvent((e: FrameEvent) => {
    setReady(true)
    if (e.type === 'error') {
      if (!navigator.onLine) onTrouble(TROUBLE.offline)
      else if (GONE.has(e.code)) onGone()
      else onTrouble(TROUBLE.other)
    }
    // at its end YouTube would offer other videos
    if (e.type === 'state' && e.state === STATE.ended) onEnd()
  })
  const silent = useEffectEvent(() =>
    onTrouble(navigator.onLine ? TROUBLE.silent : TROUBLE.offline)
  )
  useEffect(() => connect(frame.current!, (e) => heard(e)), [])
  useEffect(() => {
    if (ready) return
    const timer = setTimeout(() => silent(), SILENT)
    return () => clearTimeout(timer)
  }, [ready])
  const q = new URLSearchParams({ autoplay: '1', playsinline: '1', rel: '0', enablejsapi: '1' })
  if (video.start) q.set('start', String(video.start))
  if (video.end) q.set('end', String(video.end))
  return (
    <iframe
      ref={frame}
      src={`${YOUTUBE_ORIGIN}/embed/${video.id}?${q}`}
      title={title}
      allow="autoplay; encrypted-media; fullscreen"
      referrerPolicy="strict-origin-when-cross-origin"
    />
  )
}
