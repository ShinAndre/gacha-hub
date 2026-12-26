import { useEffect, useRef, useState } from 'react'
import type { StageVideo } from '../../../shared/stage-videos'
import type { SourceState } from '../../../shared/types'
import { useSilence } from './musicContext'
import { SourceBadge } from './SourceBadge'
import { VideoFrame } from './VideoFrame'
import { TROUBLE } from './videoTrouble'
import './skills.css'

type Playing = { video: StageVideo; start: number | null }

/** Guides of well known players for a stage, played from the moment it starts. Remount (key) per stage. */
export function StageVideos({
  stageId,
  auto = false
}: {
  stageId: string
  /** the first one starts at once */
  auto?: boolean
}): React.JSX.Element | null {
  const [answer, setAnswer] = useState<{ state?: SourceState; list: StageVideo[] } | null>(null)
  const [playing, setPlaying] = useState<Playing | null>(null)
  const [trouble, setTrouble] = useState<string | null>(null)
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set())
  const asked = useRef(0)
  useSilence(playing !== null)

  const play = async (video: StageVideo): Promise<void> => {
    const turn = ++asked.current
    setTrouble(navigator.onLine ? null : TROUBLE.offline)
    if (!navigator.onLine) return setPlaying(null)
    const start = video.several
      ? await window.hub.getVideoStart(video.id, stageId).catch((e) => {
          console.error('start of the stage not read', e)
          return null
        })
      : 0
    if (turn === asked.current) setPlaying({ video, start })
  }
  const stop = (why: string | null = null): void => {
    asked.current++
    setPlaying(null)
    setTrouble(why)
  }

  const first = useRef(play)
  useEffect(() => {
    let alive = true
    window.hub.getStageVideos(stageId).then(
      ({ state, data }) => {
        if (!alive) return
        setAnswer({ state, list: data ?? [] })
        if (auto && data?.length) void first.current(data[0])
      },
      (e) => {
        console.error('videos not read', e)
        if (alive) setAnswer({ list: [] })
      }
    )
    return () => {
      alive = false
      // eslint-disable-next-line react-hooks/exhaustive-deps
      asked.current++
    }
  }, [stageId, auto])

  if (answer?.state?.errorCode === 'disabled') return null
  const left = (answer?.list ?? []).filter((v) => !gone.has(v.id))
  return (
    <section className="guide-card stage-videos">
      <h3>Video guides</h3>
      {!answer && <p className="loading">Loading…</p>}
      {answer?.state && <SourceBadge source={answer.state} />}
      {answer && left.length === 0 && (
        <p>Neither KyoStinV nor Eckogen has a guide for this stage that can be played here.</p>
      )}
      {playing && (
        <div className="skills-screen skills-video">
          <VideoFrame
            key={playing.video.id}
            video={{ id: playing.video.id, start: playing.start ?? 0 }}
            title={`Video guide by ${playing.video.by}`}
            onEnd={() => stop()}
            onTrouble={stop}
            onGone={() => {
              const { id } = playing.video
              setGone(new Set([...gone, id]))
              const next = left[left.findIndex((v) => v.id === id) + 1] as StageVideo | undefined
              if (next) void play(next)
              else stop('This video can no longer be played here.')
            }}
          />
        </div>
      )}
      {playing?.start === null && (
        <p className="guide-dim">This video shows several stages: look for this one in it.</p>
      )}
      {trouble && <p role="alert">{trouble}</p>}
      <div className="guide-switch" role="group" aria-label="Video guides">
        {left.map((v) => (
          <button
            key={v.id}
            type="button"
            className="shell-button"
            aria-pressed={playing?.video.id === v.id}
            onClick={() => void play(v)}
          >
            {v.by}: {v.label}
          </button>
        ))}
        {playing && (
          <button type="button" className="shell-button" onClick={() => stop()}>
            Stop
          </button>
        )}
      </div>
    </section>
  )
}
