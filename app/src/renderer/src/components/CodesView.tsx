import { useEffect, useRef, useState } from 'react'
import type { Code, SourceState } from '../../../shared/types'
import { isStale } from '../../../shared/freshness'
import { SourceBadge } from './SourceBadge'

const fmtDate = (iso: string): string => new Date(iso).toLocaleDateString('it-IT')
const redeemUrl = (code: string): string => `https://hsr.hoyoverse.com/gift?code=${encodeURIComponent(code)}`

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
      <button type="button" onClick={() => void copy()}>
        Copia
      </button>
      {res && (
        <span className="copy-result" role="status">
          {res === 'ok' ? 'Copiato' : 'Copia non riuscita'}
        </span>
      )}
    </>
  )
}

export type CodeSource = SourceState & { sourceUpdated?: string; retired?: boolean }

export function CodesView({ codes, sources }: { codes: Code[]; sources: CodeSource[] }): React.JSX.Element {
  return (
    <section className="codes-view">
      {sources.map((s) => (
        <span key={s.providerId}>
          <SourceBadge source={s} sourceUpdated={s.sourceUpdated} />
          {s.retired && !isStale(s.sourceUpdated, new Date().toISOString()) && (
            <>
              {' '}
              <strong className="source-stale">Possibile dato superato</strong>
            </>
          )}
        </span>
      ))}
      {codes.length === 0 ? (
        <p>Nessun codice attivo</p>
      ) : (
        <ul className="codes-list">
          {codes.map((c) => (
            <li key={c.code} className="code-row">
              <strong className="code-value">{c.code}</strong>
              {c.status === 'uncertain' && (
                <span className="code-uncertain">
                  <b>Incerto</b> (scaduto per: {c.seenExpiredIn.join(', ')})
                </span>
              )}
              <span className="code-rewards">{c.rewards || 'non indicato dalla fonte'}</span>
              <small className="code-meta">
                Fonti: {c.seenActiveIn.join(', ')} · controllato il {fmtDate(c.lastSeen)}
              </small>
              <CopyButton code={c.code} />
              <button type="button" onClick={() => void window.hub.openExternal(redeemUrl(c.code))}>
                Riscatta
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
