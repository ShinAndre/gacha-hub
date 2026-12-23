import { useEffect, useMemo, useRef, useState } from 'react'
import type { CatalogueGame, GamePreview } from '../../../shared/added-games'
import { GAMES } from '../../../shared/games'
import { toImgUrl } from '../../../shared/imgUrl'
import { normalizeName } from '../../../shared/names'
import type { AddedGameId, GameId } from '../../../shared/types'
import type { Settings } from '../../../main/settings'
import { addGame, removeGame } from '../store'
import './game-settings.css'

/** More than these are found with another letter. */
const SHOWN = 24

type Read<T> = { state: 'loading' } | { state: 'failed' } | { state: 'ready'; value: T }

/** Games added to those of the app, and the way to add another. */
export function GameSettings({
  games,
  onOpen
}: {
  games: Settings['games']
  /** shows a game that was just added */
  onOpen: (game: GameId) => void
}): React.JSX.Element {
  const [adding, setAdding] = useState(false)
  const opener = useRef<HTMLButtonElement>(null)
  return (
    <>
      <h3>Games</h3>
      {games.length === 0 ? (
        <p>
          You can add other gacha games: Gacha Hub looks for their characters, tier lists, builds,
          codes and guides, and keeps them up to date like the others.
        </p>
      ) : (
        <ul className="added-games">
          {games.map((g) => (
            <AddedRow key={g.id} id={g.id} name={g.name} />
          ))}
        </ul>
      )}
      {adding ? (
        <AddGame
          onClose={() => {
            setAdding(false)
            // the button is not there yet
            requestAnimationFrame(() => opener.current?.focus())
          }}
          onOpen={onOpen}
        />
      ) : (
        <button ref={opener} type="button" className="shell-button" onClick={() => setAdding(true)}>
          Add a game
        </button>
      )}
    </>
  )
}

function AddedRow({ id, name }: { id: AddedGameId; name: string }): React.JSX.Element {
  const [asking, setAsking] = useState(false)
  const [removing, setRemoving] = useState(false)
  const remove = async (): Promise<void> => {
    setRemoving(true)
    if (await removeGame(id)) return
    setRemoving(false)
    setAsking(false)
  }
  return (
    <li>
      <b>{name}</b>
      {asking ? (
        <>
          <span>Remove it with its downloaded data?</span>
          <button
            type="button"
            className="shell-button"
            disabled={removing}
            onClick={() => void remove()}
          >
            Remove {name}
          </button>
          <button
            type="button"
            className="shell-button"
            autoFocus
            disabled={removing}
            onClick={() => setAsking(false)}
          >
            Keep it
          </button>
        </>
      ) : (
        <button
          type="button"
          className="shell-button"
          aria-label={`Remove ${name}`}
          onClick={() => setAsking(true)}
        >
          Remove
        </button>
      )}
    </li>
  )
}

function AddGame({
  onClose,
  onOpen
}: {
  onClose: () => void
  onOpen: (game: GameId) => void
}): React.JSX.Element {
  const [catalogue, setCatalogue] = useState<Read<CatalogueGame[]>>({ state: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [text, setText] = useState('')
  const [picked, setPicked] = useState<CatalogueGame | null>(null)
  useEffect(() => {
    let alive = true
    void window.hub.getCatalogue().then(
      (value) => {
        if (alive) setCatalogue({ state: 'ready', value })
      },
      (e) => {
        console.error('catalogue not read', e)
        if (alive) setCatalogue({ state: 'failed' })
      }
    )
    return () => {
      alive = false
    }
  }, [attempt])
  const all = catalogue.state === 'ready' ? catalogue.value : null
  const found = useMemo(() => {
    const wanted = normalizeName(text)
    const there = new Set<string>(GAMES.map((g) => g.id))
    return (all ?? []).filter(
      (g) =>
        !there.has(g.id) && (!text.trim() || (wanted && normalizeName(g.name).includes(wanted)))
    )
  }, [all, text])

  return (
    <div className="add-game">
      <div className="search">
        <input
          type="search"
          autoFocus
          aria-label="Search a game to add"
          placeholder="Search a game"
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setPicked(null)
          }}
        />
        <button type="button" className="shell-button" onClick={onClose}>
          Close
        </button>
      </div>
      <p role="status" className="add-game-state">
        {catalogue.state === 'loading' && 'Looking for the games…'}
        {catalogue.state === 'failed' && 'The list of games could not be read.'}
        {all &&
          found.length === 0 &&
          (text.trim()
            ? `No game matches “${text.trim()}”. Only games that gacha.gg covers can be added.`
            : 'Every game is already here.')}
        {all &&
          !picked &&
          found.length > SHOWN &&
          `${found.length} games: type a name to find one.`}
      </p>
      {catalogue.state === 'failed' && (
        <button
          type="button"
          className="shell-button"
          onClick={() => {
            setCatalogue({ state: 'loading' })
            setAttempt((n) => n + 1)
          }}
        >
          Try again
        </button>
      )}
      {picked ? (
        <Preview key={picked.id} game={picked} onBack={() => setPicked(null)} onOpen={onOpen} />
      ) : (
        <ul className="catalogue">
          {found.slice(0, SHOWN).map((g) => (
            <li key={g.id}>
              <button type="button" onClick={() => setPicked(g)}>
                <img src={toImgUrl(g.icon)} alt="" loading="lazy" />
                <span>{g.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

const count = (n: number, one: string): string =>
  `${n.toLocaleString('en-US')} ${one}${n === 1 ? '' : 's'}`

type Counted =
  { state: 'no' } | { state: 'reading'; next: number } | { state: 'done'; found: number }

/** Characters with a page about their build: not all of them have one in it. */
const atMost = (p: GamePreview | null): number =>
  p?.builds.find((b) => b.characters !== null)?.characters ?? 0

const buildsOf = (pages: number, counted: Counted): string =>
  counted.state === 'done'
    ? count(counted.found, 'character')
    : `up to ${count(pages, 'character')}` +
      (counted.state === 'reading' ? `, ${counted.next} checked` : '')

/** What will be there and what will not, before anything is saved. */
function Preview({
  game,
  onBack,
  onOpen
}: {
  game: CatalogueGame
  onBack: () => void
  onOpen: (game: GameId) => void
}): React.JSX.Element {
  const [preview, setPreview] = useState<Read<GamePreview | null>>({ state: 'loading' })
  const [saving, setSaving] = useState<'no' | 'yes' | 'failed'>('no')
  useEffect(() => {
    let alive = true
    void window.hub.previewGame(game.id).then(
      (value) => {
        if (alive) setPreview({ state: 'ready', value })
      },
      (e) => {
        console.error('preview not read', e)
        if (alive) setPreview({ state: 'failed' })
      }
    )
    return () => {
      alive = false
    }
  }, [game.id])
  const [counted, setCounted] = useState<Counted>({ state: 'no' })
  const pages = (preview.state === 'ready' && atMost(preview.value)) || 0
  useEffect(() => {
    if (pages === 0) return
    let alive = true
    void (async () => {
      let [next, found] = [0, 0]
      while (alive && next < pages) {
        const part = await window.hub.countBuilds(game.id, next)
        if (!alive) return
        if (!part || part.next <= next) return setCounted({ state: 'no' })
        next = part.next
        found += part.found
        setCounted(next < pages ? { state: 'reading', next } : { state: 'done', found })
      }
    })().catch((e) => {
      console.error('builds not counted', e)
      if (alive) setCounted({ state: 'no' })
    })
    return () => {
      alive = false
    }
  }, [game.id, pages])
  const add = async (): Promise<void> => {
    setSaving('yes')
    if (await addGame(game.id)) onOpen(game.id)
    else setSaving('failed')
  }
  const p = preview.state === 'ready' ? preview.value : null
  const rows: [string, string | null][] = p
    ? [
        ['Characters', count(p.characters, 'character')],
        ['Tier lists', p.tiers.join(' and ') || null],
        [
          'Builds',
          p.builds
            .filter((b) => b.characters === null || counted.state !== 'done' || counted.found > 0)
            .map((b) =>
              b.characters === null ? b.source : `${b.source} (${buildsOf(b.characters, counted)})`
            )
            .join(' and ') || null
        ],
        [
          'Codes',
          p.codes === null ? null : p.codes === 0 ? 'None active now' : `${p.codes} active`
        ],
        ['Guides', p.guides.length ? p.guides.join(', ') : null]
      ]
    : []
  return (
    <section
      className="game-preview"
      aria-label={game.name}
      aria-busy={preview.state === 'loading'}
    >
      <h4>
        <img src={toImgUrl(game.icon)} alt="" />
        {game.name}
      </h4>
      <p role="status">
        {preview.state === 'loading' && 'Looking at what the sources have…'}
        {preview.state === 'failed' &&
          'The characters of this game could not be read, so it cannot be added now. Go back and try again later.'}
        {preview.state === 'ready' &&
          !p &&
          'The sources have no characters for this game yet, so it cannot be added.'}
      </p>
      {p && (
        <>
          <ul className="preview-faces" aria-hidden="true">
            {p.samples.map((s) => (
              <li key={s.name}>
                <img src={toImgUrl(s.icon)} alt="" />
                <span>{s.name}</span>
              </li>
            ))}
          </ul>
          <dl>
            {rows.map(([label, value]) => (
              <div key={label} data-missing={value === null}>
                <dt>{label}</dt>
                <dd>{value ?? 'Not found'}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
      {saving === 'failed' && (
        <p className="form-error" role="alert">
          The game could not be added. Try again shortly.
        </p>
      )}
      <div className="settings-actions">
        {p && (
          <button
            type="button"
            className="shell-button primary"
            disabled={saving === 'yes'}
            onClick={() => void add()}
          >
            Add {game.name}
          </button>
        )}
        <button type="button" className="shell-button" onClick={onBack}>
          Back to the list
        </button>
      </div>
    </section>
  )
}
