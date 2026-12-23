import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  eventStatus,
  shownRun,
  type EventStatus,
  type Stage,
  type StageGroup,
  type StageIndex
} from '../../../shared/guides'

export interface StagePlace {
  /** groups left open */
  open: string[]
  text: string
  scroll: number
  /** the stage opened last takes the focus when its page is left */
  last?: string
}

const STATUS: { id: EventStatus; label: string }[] = [
  { id: 'running', label: 'Running now' },
  { id: 'upcoming', label: 'Coming next' },
  { id: 'permanent', label: 'Always open' },
  { id: 'closed', label: 'Closed' }
]
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
/** The day of the global server changes at 04:00, UTC-7. */
const SERVER_DAY = 11 * 3_600_000
const FOUND = 80

const day = (iso: string): string => new Date(iso).toLocaleDateString('en-GB')
const moment = (iso: string): string =>
  new Date(iso).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short' })

/** 1 (Monday) to 7. */
// eslint-disable-next-line react-refresh/only-export-components
export const serverDay = (now: number): number => new Date(now - SERVER_DAY).getUTCDay() || 7

function when(g: StageGroup, status: EventStatus, now: string): string {
  const run = shownRun(g, now)
  if (!run) return ''
  if (status === 'running') return `Ends ${moment(run.end)}`
  if (status === 'upcoming') return `Starts ${moment(run.start)}`
  return `Last run ${day(run.start)} – ${day(run.end)}`
}

export function StageList({
  index,
  events,
  place,
  onKeep,
  onOpen
}: {
  index: StageIndex
  /** the events; otherwise episodes, Annihilation and supplies */
  events: boolean
  /** how the list was left */
  place: () => StagePlace
  onKeep: (changed: Partial<StagePlace>) => void
  onOpen: (id: string) => void
}): React.JSX.Element {
  const [open, setOpen] = useState(() => new Set(place().open))
  const [text, setText] = useState(() => place().text)
  const [now] = useState(() => new Date().toISOString())
  const root = useRef<HTMLDivElement>(null)
  const groups = useMemo(
    () => index.groups.filter((g) => (g.kind === 'event') === events),
    [index, events]
  )

  useLayoutEffect(() => {
    const page = root.current?.closest('main')
    if (!page) return
    // back where it was, on the stage that was open
    const { scroll, last } = place()
    page.scrollTop = scroll
    if (last) {
      const button = [...page.querySelectorAll<HTMLElement>('[data-stage]')].find(
        (b) => b.dataset.stage === last
      )
      button?.focus({ preventScroll: true })
      onKeep({ last: undefined })
    }
    const keep = (): void => onKeep({ scroll: page.scrollTop })
    page.addEventListener('scroll', keep, { passive: true })
    return () => page.removeEventListener('scroll', keep)
  }, [place, onKeep])

  const openStage = (id: string): void => {
    onKeep({ last: id })
    onOpen(id)
  }
  const toggle = (id: string, on: boolean): void => {
    if (open.has(id) === on) return
    const next = new Set(open)
    if (on) next.add(id)
    else next.delete(id)
    onKeep({ open: [...next] })
    setOpen(next)
  }

  const wanted = text.trim().toLowerCase()
  const found = useMemo(
    () =>
      wanted
        ? groups.flatMap((g) => {
            const all = `${g.label} ${g.name}`.toLowerCase().includes(wanted)
            return g.stages
              .filter(
                (s) =>
                  all ||
                  s.code.toLowerCase().includes(wanted) ||
                  s.name.toLowerCase().includes(wanted)
              )
              .map((stage) => ({ stage, group: g }))
          })
        : [],
    [groups, wanted]
  )
  const today = serverDay(Date.parse(now))

  const group = (g: StageGroup): React.JSX.Element => {
    const isOpen = open.has(g.id)
    const status = eventStatus(g, now)
    return (
      <details
        key={g.id}
        className="guide-card stage-group"
        open={isOpen}
        onToggle={(e) => toggle(g.id, e.currentTarget.open)}
      >
        <summary>
          <h3>{g.name}</h3>
          <small className="guide-dim">
            {[
              g.label,
              g.kind === 'event' && when(g, status, now),
              g.days && `Open ${g.days.map((d) => DAYS[d - 1]).join(', ')}`,
              `${countCodes(g.stages)} stages`
            ]
              .filter(Boolean)
              .join(' · ')}
          </small>
          {g.kind === 'supplies' && (!g.days || g.days.includes(today)) && (
            <strong className="guide-ok">Open today</strong>
          )}
        </summary>
        {isOpen && <StageButtons stages={g.stages} onOpen={openStage} />}
      </details>
    )
  }

  return (
    <div ref={root}>
      <div className="search">
        <input
          type="search"
          aria-label="Search stages"
          placeholder={events ? 'Search events or stages' : 'Search episodes or stages'}
          value={text}
          onChange={(e) => {
            onKeep({ text: e.target.value })
            setText(e.target.value)
          }}
        />
        <p role="status">
          {wanted &&
            (found.length === 0
              ? `No stage matches “${text.trim()}”.`
              : found.length > FOUND
                ? `The first ${FOUND} of ${found.length} stages`
                : '')}
        </p>
      </div>
      {wanted ? (
        <StageButtons
          stages={found.slice(0, FOUND).map((f) => f.stage)}
          groupOf={new Map(found.map((f) => [f.stage.id, f.group.name]))}
          onOpen={openStage}
        />
      ) : events ? (
        STATUS.map(({ id, label }) => {
          const those = groups.filter((g) => eventStatus(g, now) === id)
          return (
            those.length > 0 && (
              <section key={id} className="stage-part">
                <h2>{label}</h2>
                {those.map(group)}
              </section>
            )
          )
        })
      ) : (
        groups.map(group)
      )}
    </div>
  )
}

const countCodes = (stages: Stage[]): number => new Set(stages.map((s) => s.code)).size

/** One button per code: the modes of a stage are chosen on its page, which opens on the Standard one. */
function StageButtons({
  stages,
  groupOf,
  onOpen
}: {
  stages: Stage[]
  groupOf?: Map<string, string>
  onOpen: (id: string) => void
}): React.JSX.Element {
  const shown = stages.filter(
    (s) =>
      !s.mode ||
      s.mode === 'Standard' ||
      !stages.some((o) => o.code === s.code && o.mode === 'Standard')
  )
  return (
    <ul className="stage-buttons">
      {shown.map((s) => (
        <li key={s.id}>
          <button type="button" data-stage={s.id} onClick={() => onOpen(s.id)}>
            <b>{s.code}</b>
            <span>{s.name}</span>
            <small className="guide-dim">
              {[groupOf?.get(s.id), s.boss && 'Boss', s.level, s.sanity > 0 && `${s.sanity} sanity`]
                .filter(Boolean)
                .join(' · ')}
            </small>
          </button>
        </li>
      ))}
    </ul>
  )
}
