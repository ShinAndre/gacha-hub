import { useState } from 'react'
import type { Character } from '../../../shared/types'
import { useSearch } from '../hooks'
import { Picture } from './Picture'
import './overlay.css'

const FOUND = 8

/** The characters picked for a window over the game: a click takes one away, the search adds another. */
export function TeamPicker({
  characters,
  team,
  most,
  what,
  onChange
}: {
  characters: Character[]
  team: Character[]
  most: number
  /** what the game calls them, with its article: "an operator" */
  what: string
  onChange: (ids: string[]) => void
}): React.JSX.Element {
  const [text, setText] = useState('')
  const found = useSearch(characters, text)
  const ids = team.map((c) => c.id)
  return (
    <>
      <ul className="live-team">
        {team.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              className="shell-button"
              aria-label={`Remove ${c.name}`}
              onClick={() => onChange(ids.filter((id) => id !== c.id))}
            >
              <Picture url={c.icon} shape="face" loading="lazy" />
              {c.name} <span aria-hidden="true">×</span>
            </button>
          </li>
        ))}
      </ul>
      {team.length < most && (
        <div className="search">
          <input
            type="search"
            value={text}
            placeholder={`Add ${what}`}
            aria-label={`Add ${what}`}
            onChange={(e) => setText(e.target.value)}
          />
        </div>
      )}
      {text.trim() && team.length < most && (
        <ul className="live-team">
          {found
            .filter((c) => !ids.includes(c.id))
            .slice(0, FOUND)
            .map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  className="shell-button"
                  aria-label={`Add ${c.name}`}
                  onClick={() => {
                    onChange([...ids, c.id])
                    setText('')
                  }}
                >
                  <Picture url={c.icon} shape="face" loading="lazy" />
                  {c.name}
                </button>
              </li>
            ))}
        </ul>
      )}
    </>
  )
}
