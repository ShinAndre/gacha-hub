import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { buildFields, buildVariants, teamMembers } from '../../../shared/builds'
import { totalOf, type Costs } from '../../../shared/costs'
import type { CardGame } from '../../../shared/over-game'
import { buildErrorMessage } from '../../../shared/sourceErrors'
import type { Build, BuildField, Character } from '../../../shared/types'
import { useBuild, useCosts, useGameData } from '../hooks'
import { initStore, setSettingsState, useStore } from '../store'
import { Picture } from './Picture'
import { MemberIcon } from './Teams'
import './overlay.css'

/** Longer values are advice to read, not names. */
const LONG = 60
/** Between two pages, as in the style. */
const GAP = 24

/** The cards of the characters picked in the app, over the game. It knows nothing of what happens in the game. */
export function CardOverlay({ game }: { game: CardGame }): React.JSX.Element | null {
  const { settings } = useStore()
  const { characters } = useGameData(game)
  const [at, setAt] = useState(0)
  const [page, setPage] = useState(0)
  const [taken, setTaken] = useState('')
  const saved = settings?.overlayTeam?.[game]
  const team = useMemo(
    () => (saved ?? []).flatMap((id) => characters.find((c) => c.id === id) ?? []),
    [saved, characters]
  )
  const { length } = team
  const place = length > 0 ? ((at % length) + length) % length : 0

  useEffect(() => {
    document.documentElement.dataset.overlay = ''
    return initStore()
  }, [])
  useEffect(() => {
    const api = window.overlay
    if (!api) return
    const offs = [
      api.onKey((key) => {
        if (key === 'guide') return setPage((p) => p + 1)
        setPage(0)
        if (key !== 'team') return setAt((n) => n + (key === 'back' ? -1 : 1))
        // changed in the app: from the first one again
        setAt(0)
        window.hub.getSettings().then(setSettingsState, (e) => console.error('team not read', e))
      }),
      api.onTaken(setTaken)
    ]
    api.show(true).catch((e) => console.error('overlay not shown', e))
    return () => offs.forEach((off) => off())
  }, [])

  if (!settings || characters.length === 0) return null
  const c = team[place] as Character | undefined
  return (
    <main className="overlay">
      {c ? (
        <Card
          key={c.id}
          character={c}
          characters={characters}
          page={page}
          place={length > 1 ? `${place + 1} of ${length}` : ''}
        />
      ) : (
        <p>Pick who to show here in the Guides of Gacha Hub.</p>
      )}
      <footer>
        {length > 1 && 'F6 back, F7 next, '}F8 hide, F9 move
        {taken && <p>Used by another program: {taken}</p>}
      </footer>
    </main>
  )
}

function Card({
  character: c,
  characters,
  page,
  place
}: {
  character: Character
  characters: Character[]
  page: number
  place: string
}): React.JSX.Element {
  const { build, state: buildState } = useBuild(c.game, c.id)
  const { costs, state: costsState } = useCosts(c.game, c.id)
  const flow = useRef<HTMLDivElement>(null)
  const [pages, setPages] = useState(1)
  // nothing can be scrolled over a game: what does not fit is on the next page
  useLayoutEffect(() => {
    const box = flow.current
    if (!box) return
    const count = (): void =>
      setPages(Math.max(1, Math.round((box.scrollWidth + GAP) / (box.clientWidth + GAP)) || 1))
    count()
    // the letters of the theme may come later
    let alive = true
    void document.fonts?.ready.then(() => alive && count())
    return () => {
      alive = false
    }
  }, [build, costs, buildState, costsState])
  const shown = page % pages
  return (
    <>
      <header className="card-head">
        <Picture url={c.icon} shape="face" />
        <div>
          <strong>{c.name}</strong>
          <span>{[c.element, c.path, place].filter(Boolean).join(', ')}</span>
        </div>
      </header>
      <div className="card-pages">
        <div ref={flow} className="card-flow">
          <div className="card-text" style={{ translate: `calc(${-shown} * (100% + ${GAP}px)) 0` }}>
            {build ? (
              <BuildCard build={build} characters={characters} />
            ) : (
              <p>{buildState ? buildErrorMessage(buildState.errorCode) : 'Loading build…'}</p>
            )}
            {costs && totalOf(costs).length > 0 && <Resources costs={costs} />}
          </div>
        </div>
      </div>
      {pages > 1 && (
        <p className="overlay-line">
          <b>F10:</b> page {shown + 1} of {pages}
        </p>
      )}
    </>
  )
}

function BuildCard({
  build,
  characters
}: {
  build: Build
  characters: Character[]
}): React.JSX.Element {
  const variants = buildVariants(build)
  return (
    <>
      {variants.map((v, i) => (
        <section key={i}>
          {variants.length > 1 && <h3>{v.name}</h3>}
          {(buildFields(build, v) ?? []).map((f) => (
            <Field key={f.label} field={f} />
          ))}
        </section>
      ))}
      {build.teams.map((t, i) => {
        const members = teamMembers(t.members, characters, new Set())
        return (
          <section key={i} className="card-part">
            <h4>{t.name}</h4>
            <p className="card-faces">
              {members.map((m, n) => (
                <MemberIcon key={n} {...m} />
              ))}
            </p>
            <p>{members.map((m) => m.character?.name ?? m.name).join(', ')}</p>
          </section>
        )
      })}
      {build.summary && (
        <section className="card-part">
          <h4>In short</h4>
          <p>{build.summary}</p>
        </section>
      )}
      <p className="card-source">
        Build by {build.source}
        {build.sourceUpdated &&
          `, updated on ${new Date(build.sourceUpdated).toLocaleDateString('en-GB', { timeZone: 'UTC' })}`}
      </p>
    </>
  )
}

function Field({ field: { label, values } }: { field: BuildField }): React.JSX.Element | null {
  if (values.length === 0) return null
  // a priority is one line already, however long
  const advice = !/priority$/i.test(label) && values.some((v) => v.length > LONG)
  return (
    <div className={advice ? undefined : 'card-part'}>
      <h4>{label}</h4>
      {advice ? values.map((v, i) => <p key={i}>{v}</p>) : <p>{values.join(', ')}</p>}
    </div>
  )
}

function Resources({ costs }: { costs: Costs }): React.JSX.Element {
  return (
    <section className="card-resources">
      <h3>Resources to max</h3>
      <p>From level 1 to: {costs.goal}.</p>
      <ul>
        {totalOf(costs).map((i) => (
          <li key={i.name}>
            <span>{i.name}</span> <b>{i.count.toLocaleString('en-US')}</b>
          </li>
        ))}
      </ul>
      {costs.notes.map((n) => (
        <p key={n} className="card-source">
          {n}
        </p>
      ))}
    </section>
  )
}
