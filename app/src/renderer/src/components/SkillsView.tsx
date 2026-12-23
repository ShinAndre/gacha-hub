import { useEffect, useRef, useState } from 'react'
import { toClipUrl, toImgUrl } from '../../../shared/imgUrl'
import type { Skill, SkillEntry } from '../../../shared/skills'
import { usePauseMusic } from './musicContext'
import { YOUTUBE_ORIGIN } from './youtubeFrame'

/**
 * Skills of the open character, under its page in every theme: picking one plays its animation. For the games that
 * have none, the official video of its moves. Remount (key) per character.
 */
export function SkillsView({ entry }: { entry: SkillEntry }): React.JSX.Element | null {
  if (entry.video) return <MovesVideo id={entry.video} name={entry.name} />
  if (!entry.skills.length) return null
  return <SkillList entry={entry} />
}

function SkillList({ entry }: { entry: SkillEntry }): React.JSX.Element {
  const [at, setAt] = useState(0)
  const [playing, setPlaying] = useState(false)
  const skill = entry.skills[at] ?? entry.skills[0]
  const stage = useRef<HTMLDivElement>(null)
  // in a narrow window the animation is above the list, maybe out of sight
  useEffect(() => {
    if (playing && stage.current && stage.current.getBoundingClientRect().top < 0)
      stage.current.scrollIntoView({ block: 'start' })
  }, [at, playing])
  return (
    <section className="skills" aria-labelledby="skills-heading">
      <h3 id="skills-heading">Skills</h3>
      <div className="skills-in">
        <ul className="skills-list">
          {entry.skills.map((s, i) => (
            <li key={i}>
              <button
                type="button"
                aria-pressed={i === at}
                onClick={() => {
                  setAt(i)
                  setPlaying(true)
                }}
              >
                <SkillIcon skill={s} />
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
            key={at}
            skill={skill}
            playing={playing}
            onToggle={() => setPlaying(!playing)}
          />
          <h4>{skill.name}</h4>
          {skill.text.split('\n').map((line, i) => (
            <p key={i}>{line}</p>
          ))}
          <button
            type="button"
            className="skills-source"
            onClick={() => void window.hub.openExternal(entry.url)}
          >
            Open on HoYoWiki
          </button>
        </div>
      </div>
    </section>
  )
}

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
  onToggle
}: {
  skill: Skill
  playing: boolean
  onToggle: () => void
}): React.JSX.Element {
  const [shown, setShown] = useState(0)
  const clip = skill.clips[shown]
  if (!clip) return <p className="skills-none">The source has no animation of this skill.</p>
  return (
    <>
      <div className="skills-screen">
        {playing ? (
          <Animation key={clip.url} url={clip.url} label={clip.note ?? skill.name} />
        ) : null}
        <button type="button" className="skills-play" onClick={onToggle}>
          {playing ? 'Stop' : 'Play the animation'}
        </button>
      </div>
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
  return (
    <>
      {state === 'loading' && <p role="status">Loading the animation…</p>}
      {state === 'failed' ? (
        <p role="status">The animation could not be downloaded. Try again shortly.</p>
      ) : (
        <img
          src={toClipUrl(url)}
          alt={`Animation: ${label}`}
          onLoad={() => setState('ready')}
          onError={() => setState('failed')}
        />
      )}
    </>
  )
}

function MovesVideo({ id, name }: { id: string; name: string }): React.JSX.Element {
  const pauseMusic = usePauseMusic()
  const [playing, setPlaying] = useState(false)
  return (
    <section className="skills" aria-labelledby="skills-heading">
      <h3 id="skills-heading">Skills in combat</h3>
      <div className="skills-screen skills-video">
        {playing ? (
          <iframe
            src={`${YOUTUBE_ORIGIN}/embed/${id}?autoplay=1&playsinline=1&rel=0`}
            title={`Combat video of ${name}`}
            allow="autoplay; encrypted-media; fullscreen"
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : (
          <button
            type="button"
            className="skills-play"
            onClick={() => {
              pauseMusic()
              setPlaying(true)
            }}
          >
            Play the official video
          </button>
        )}
      </div>
      <p className="skills-note">Official video, played from YouTube.</p>
    </section>
  )
}
