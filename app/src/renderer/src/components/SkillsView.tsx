import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { toClipUrl, toImgUrl } from '../../../shared/imgUrl'
import type { Skill, SkillEntry, SkillVideo } from '../../../shared/skills'
import { SILENT } from './attempt'
import { LayeredAnimation } from './LayeredAnimation'
import { useSilence } from './musicContext'
import { connect, STATE, YOUTUBE_ORIGIN, type FrameEvent } from './youtubeFrame'

/**
 * Skills of the open character, under its page in every theme: picking one plays its animation. Then a video of its
 * moves, the only thing there is for some games. Remount (key) per character.
 */
export function SkillsView({ entry }: { entry: SkillEntry }): React.JSX.Element {
  return (
    <>
      {entry.skills.length > 0 && <SkillList entry={entry} />}
      {entry.videos && entry.videos.length > 0 && (
        <MovesVideo videos={entry.videos} name={entry.name} />
      )}
    </>
  )
}

function SkillList({ entry }: { entry: SkillEntry }): React.JSX.Element {
  const [picked, setPicked] = useState({ at: 0, name: entry.skills[0].name })
  const [playing, setPlaying] = useState(false)
  // the list may change under it, when the source is read again
  const same = entry.skills[picked.at]?.name === picked.name
  const at = same
    ? picked.at
    : Math.max(
        0,
        entry.skills.findIndex((s) => s.name === picked.name)
      )
  const skill = entry.skills[at]
  const url = skill.url ?? entry.url
  // without any there would be a column of empty circles
  const icons = entry.skills.some((s) => s.icon)
  const stage = useRef<HTMLDivElement>(null)
  // in a narrow window the animation is above the list, maybe out of sight
  useEffect(() => {
    if (playing && stage.current && stage.current.getBoundingClientRect().top < 0)
      stage.current.scrollIntoView({ block: 'start' })
  }, [picked, playing])
  return (
    <section className="skills" aria-labelledby="skills-heading">
      <h3 id="skills-heading">Skills</h3>
      <div className="skills-in">
        <ul className="skills-list" data-plain={!icons || undefined}>
          {entry.skills.map((s, i) => (
            <li key={i}>
              <button
                type="button"
                aria-pressed={i === at}
                onClick={() => {
                  setPicked({ at: i, name: s.name })
                  setPlaying(true)
                }}
              >
                {icons && <SkillIcon skill={s} />}
                <span>
                  <b>{s.name}</b>
                  {s.type && <small>{s.type}</small>}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <div className="skills-stage" aria-live="polite" ref={stage}>
          <Clips
            // of another skill: from the first one again
            key={picked.at}
            skill={skill}
            playing={playing}
            onToggle={() => setPlaying(!playing)}
            onEnd={() => setPlaying(false)}
          />
          <h4>{skill.name}</h4>
          {skill.text && skill.text.split('\n').map((line, i) => <p key={i}>{line}</p>)}
          <button
            type="button"
            className="skills-source"
            onClick={() => void window.hub.openExternal(url)}
          >
            {`Open on ${sourceOf(url)}`}
          </button>
        </div>
      </div>
    </section>
  )
}

/** Who shows the animations, by the address of the page. */
const sourceOf = (url: string): string => {
  if (url.startsWith('https://saigo-no-dante.com/')) return 'Saigo No Dante'
  return url.startsWith('https://wutheringwaves.kurogames.com/') ? 'the official site' : 'HoYoWiki'
}
/** The others are pictures that move by themselves. */
const isLayered = (url: string): boolean => url.endsWith('/layers.json')

function SkillIcon({ skill }: { skill: Skill }): React.JSX.Element {
  const [failed, setFailed] = useState(false)
  return skill.icon && !failed ? (
    <img src={toImgUrl(skill.icon)} alt="" loading="lazy" onError={() => setFailed(true)} />
  ) : (
    <i aria-hidden="true" />
  )
}

function Clips({
  skill,
  playing,
  onToggle,
  onEnd
}: {
  skill: Skill
  playing: boolean
  onToggle: () => void
  /** of an animation that plays once */
  onEnd: () => void
}): React.JSX.Element {
  const [shown, setShown] = useState(0)
  const clip = skill.clips[shown]
  if (!clip) return <p className="skills-none">The source has no animation of this skill.</p>
  return (
    <>
      <div className="skills-screen">
        {playing &&
          (isLayered(clip.url) ? (
            <LayeredAnimation
              key={clip.url}
              url={clip.url}
              label={clip.note ?? skill.name}
              onEnd={onEnd}
            />
          ) : (
            <Animation key={clip.url} url={clip.url} label={clip.note ?? skill.name} />
          ))}
        <button type="button" className="skills-play" onClick={onToggle}>
          {playing ? 'Stop' : 'Play the animation'}
        </button>
      </div>
      {isLayered(clip.url) && (
        <p className="skills-note">
          Animation by Saigo No Dante, a fan site: it may not be the same as in the game.
        </p>
      )}
      {skill.clips.length > 1 && (
        <div className="skills-parts" role="group" aria-label="Animations of this skill">
          {skill.clips.map((c, i) => (
            <button
              key={c.url}
              type="button"
              aria-pressed={i === shown}
              onClick={() => {
                setShown(i)
                if (!playing) onToggle()
              }}
            >
              {c.note ?? i + 1}
            </button>
          ))}
        </div>
      )}
    </>
  )
}

function Animation({ url, label }: { url: string; label: string }): React.JSX.Element {
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [tall, setTall] = useState(false)
  const image = useRef<HTMLImageElement>(null)
  useEffect(() => {
    const img = image.current!
    img.src = toClipUrl(url)
    // an image taken out of the page goes on downloading
    return () => {
      img.src = ''
    }
  }, [url])
  return (
    <>
      {state === 'loading' && <p role="status">Loading the animation…</p>}
      {state === 'failed' ? (
        <p role="status">The animation could not be downloaded. Try again shortly.</p>
      ) : (
        <img
          ref={image}
          alt={`Animation: ${label}`}
          data-tall={tall || undefined}
          onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) => {
            setTall(naturalHeight > naturalWidth)
            setState('ready')
          }}
          onError={() => setState('failed')}
        />
      )}
    </>
  )
}

const TROUBLE = {
  offline: 'You are offline. YouTube needs a connection.',
  silent: 'YouTube is not responding. Check the connection, then try again.',
  other: 'YouTube could not play the video. Try again shortly.'
}

/** The videos of a character, one at a time: when one cannot be played here the next one starts. */
function MovesVideo({ videos, name }: { videos: SkillVideo[]; name: string }): React.JSX.Element {
  // itself and not its place: the list may change while it plays
  const [picked, setPicked] = useState<SkillVideo | null>(null)
  const [playing, setPlaying] = useState(false)
  const [trouble, setTrouble] = useState<string | null>(null)
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set())
  const button = useRef<HTMLButtonElement>(null)
  const wasPlaying = useRef(false)
  useSilence(playing)
  // Play and Stop take the place of each other: the keyboard stays on them
  useEffect(() => {
    if (wasPlaying.current === playing) return
    wasPlaying.current = playing
    if (document.activeElement === document.body) button.current?.focus({ preventScroll: true })
  }, [playing])

  const left = videos.filter((v) => !gone.has(v.id))
  const video = picked && !gone.has(picked.id) ? picked : (left[0] as SkillVideo | undefined)
  const at = left.findIndex((v) => v.id === video?.id)
  const other = left[(at + 1) % left.length] as SkillVideo | undefined
  const play = (v: SkillVideo): void => {
    setPicked(v)
    setTrouble(navigator.onLine ? null : TROUBLE.offline)
    setPlaying(navigator.onLine)
  }
  const stop = (why: string | null = null): void => {
    setTrouble(why)
    setPlaying(false)
  }
  return (
    <section className="skills" aria-labelledby="moves-heading">
      <h3 id="moves-heading">Skills in combat</h3>
      {video ? (
        <>
          <div className="skills-screen skills-video">
            {playing ? (
              <VideoFrame
                key={video.id}
                video={video}
                title={`Combat video of ${name}`}
                onEnd={() => stop()}
                onTrouble={stop}
                onGone={() => {
                  setGone(new Set([...gone, video.id]))
                  if (other && other.id !== video.id) setPicked(other)
                  else stop()
                }}
              />
            ) : (
              <button
                ref={button}
                type="button"
                className="skills-play"
                onClick={() => play(video)}
              >
                {video.official ? 'Play the official video' : 'Play the video'}
              </button>
            )}
          </div>
          <div className="skills-under">
            <p className="skills-note">
              {video.official ? 'Official video' : `Video by ${video.by}`}, played from YouTube.
            </p>
            {playing && (
              <button ref={button} type="button" onClick={() => stop()}>
                Stop
              </button>
            )}
            {other && other.id !== video.id && (
              <button type="button" onClick={() => play(other)}>
                Another video
              </button>
            )}
          </div>
          {trouble && (
            <p className="skills-none" role="alert">
              {trouble}
            </p>
          )}
        </>
      ) : (
        <p className="skills-none" role="status">
          The video can no longer be played here.
        </p>
      )}
    </section>
  )
}

/** Errors of the player about the video itself: wrong address, removed or private, not to be shown elsewhere. */
const GONE = new Set([2, 100, 101, 150])

function VideoFrame({
  video,
  title,
  onEnd,
  onGone,
  onTrouble
}: {
  video: SkillVideo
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
