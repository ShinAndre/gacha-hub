import type { SourceState } from '../../../shared/types'
import { isStale } from '../../../shared/freshness'

const fmtDate = (iso: string): string => new Date(iso).toLocaleDateString('en-GB', { timeZone: 'UTC' })
const fmtLocalDate = (iso: string): string => new Date(iso).toLocaleDateString('en-GB')
const fmtTime = (iso: string): string =>
  new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })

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
  // Only a page that could not be read, or a list that lost characters, has this code: the source did answer.
  const problem = source.errorCode === 'layout' ? 'The new data looks incomplete' : `${source.label} is not responding`
  let text: string
  if (source.state === 'fresh') text = source.fetchedAt ? `Updated at ${fmtTime(source.fetchedAt)}` : 'Updated'
  else if (source.state === 'saved')
    text = `Copy from ${source.fetchedAt ? fmtLocalDate(source.fetchedAt) : 'an unknown date'}${source.error ? `. ${problem}` : ''}`
  else text = `${source.label} unavailable`
  // a copy shown before the source has answered is no warning
  const look = source.state === 'saved' && !source.error ? 'copy' : source.state
  return (
    <span className={`source-badge source-${look}`} title={source.error}>
      <span className="source-label">{source.label}</span>{' '}
      <span>{text}</span>
      {sourceUpdated && (
        <>
          {' '}
          <span className="source-date">Source updated on {fmtDate(sourceUpdated)}</span>
        </>
      )}
      {isStale(sourceUpdated, now) && (
        <>
          {' '}
          <strong className="source-stale">Possibly outdated</strong>
        </>
      )}
    </span>
  )
}
