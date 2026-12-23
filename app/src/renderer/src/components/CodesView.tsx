import { useEffect, useRef, useState } from 'react'
import type { Code, GameId, SourceState } from '../../../shared/types'
import { GAME_DATA } from '../../../shared/game-data'
import { isStale } from '../../../shared/freshness'
import { SourceBadge } from './SourceBadge'

const fmtDate = (iso: string): string => new Date(iso).toLocaleDateString('en-GB')
/** The day the source writes: the last second of it, in UTC, is already the next one here. */
const fmtEnd = (iso: string): string =>
  new Date(iso).toLocaleDateString('en-GB', { timeZone: 'UTC' })

function CopyButton({ code }: { code: string }): React.JSX.Element {
  const [res, setRes] = useState<'ok' | 'fail' | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(code)
      setRes('ok')
    } catch {
      setRes('fail')
    }
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setRes(null), 2000)
  }
  return (
    <>
      <button type="button" className="shell-button" onClick={() => void copy()}>
        Copy
      </button>
      {res && (
        <span className="copy-result" role="status">
          {res === 'ok' ? 'Copied' : 'Copy failed'}
        </span>
      )}
    </>
  )
}

export type CodeSource = SourceState & { sourceUpdated?: string; retired?: boolean }

export function CodesView({
  game,
  codes,
  sources
}: {
  game: GameId
  codes: Code[]
  sources: CodeSource[]
}): React.JSX.Element {
  const now = new Date().toISOString()
  const { redeem } = GAME_DATA[game]
  return (
    <section className="codes-view">
      {sources.map((s) => (
        <span key={s.providerId}>
          <SourceBadge source={s} sourceUpdated={s.sourceUpdated} />
          {/* the badge itself only looks at the date the source declares */}
          {(s.retired || isStale(s.sourceUpdated ?? s.fetchedAt, now)) &&
            !isStale(s.sourceUpdated, now) && (
              <>
                {' '}
                <strong className="source-stale">Possibly outdated</strong>
              </>
            )}
        </span>
      ))}
      {'inGame' in redeem && codes.length > 0 && (
        <p>Codes are redeemed in the game: {redeem.inGame}.</p>
      )}
      {'howTo' in redeem && codes.length > 0 && (
        <p>
          <button
            type="button"
            className="shell-button"
            onClick={() => void window.hub.openExternal(redeem.howTo)}
          >
            How to redeem them (gacha.gg)
          </button>
        </p>
      )}
      {codes.length === 0 ? (
        <p>No active codes</p>
      ) : (
        <ul className="codes-list">
          {codes.map((c) => (
            <li key={c.code} className="code-row">
              <strong className="code-value">{c.code}</strong>
              {c.status === 'uncertain' && (
                <span className="code-uncertain">
                  <b>Uncertain</b> (expired according to: {c.seenExpiredIn.join(', ')})
                </span>
              )}
              <span className="code-rewards">{c.rewards || 'not listed by the source'}</span>
              <small className="code-meta">
                Sources: {c.seenActiveIn.join(', ')}
                {c.expires && ` · valid until ${fmtEnd(c.expires)}`}
                {c.lastSeen && ` · checked on ${fmtDate(c.lastSeen)}`}
              </small>
              <span className="code-actions">
                <CopyButton code={c.code} />
                {'url' in redeem && (
                  <button
                    type="button"
                    className="shell-button primary"
                    onClick={() => void window.hub.openExternal(redeem.url(c.code))}
                  >
                    Redeem
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
