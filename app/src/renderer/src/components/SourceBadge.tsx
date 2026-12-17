import type { SourceState } from '../../../shared/types'
import { isStale } from '../../../shared/freshness'

const fmtDate = (iso: string): string => new Date(iso).toLocaleDateString('it-IT', { timeZone: 'UTC' })
const fmtLocalDate = (iso: string): string => new Date(iso).toLocaleDateString('it-IT')
const fmtTime = (iso: string): string =>
  new Date(iso).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })

export function SourceBadge({
  source,
  sourceUpdated,
  now = new Date().toISOString()
}: {
  source: SourceState
  /** ISO date the source itself declares */
  sourceUpdated?: string
  now?: string
}): React.JSX.Element {
  let text: string
  if (source.state === 'fresh') text = source.fetchedAt ? `Aggiornato alle ${fmtTime(source.fetchedAt)}` : 'Aggiornato'
  else if (source.state === 'saved')
    text = `Copia del ${source.fetchedAt ? fmtLocalDate(source.fetchedAt) : 'data non indicata'}. ${source.label} non risponde`
  else text = `${source.label} non disponibile`
  return (
    <span className={`source-badge source-${source.state}`} title={source.error}>
      <span className="source-label">{source.label}</span>{' '}
      <span>{text}</span>
      {sourceUpdated && (
        <>
          {' '}
          <span className="source-date">Fonte aggiornata il {fmtDate(sourceUpdated)}</span>
        </>
      )}
      {isStale(sourceUpdated, now) && (
        <>
          {' '}
          <strong className="source-stale">Possibile dato superato</strong>
        </>
      )}
    </span>
  )
}
