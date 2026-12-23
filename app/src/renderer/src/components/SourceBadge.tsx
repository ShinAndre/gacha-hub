import type { SourceState } from '../../../shared/types'
import { isStale } from '../../../shared/freshness'
import { updatedWhen } from './when'

const fmtDate = (iso: string): string => new Date(iso).toLocaleDateString('en-GB', { timeZone: 'UTC' })
const fmtLocalDate = (iso: string): string => new Date(iso).toLocaleDateString('en-GB')

/**
 * What went wrong with a source. `layout`: a page that could not be read, or a list that lost characters.
 * The source did answer an account without a code: its message says what to do.
 */
function problemOf({ kind, label, error, errorCode }: SourceState): string {
  if (kind === 'account' && !errorCode && error) return error
  if (errorCode === 'layout') return 'The new data looks incomplete'
  if (errorCode === 'not-found') return `Not found on ${label}`
  if (errorCode === 'refused') return `${label} refused the request`
  return `${label} is not responding`
}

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
  if (source.state === 'fresh') text = source.fetchedAt ? `Updated ${updatedWhen(source.fetchedAt, now)}` : 'Updated'
  else if (source.state === 'saved')
    text = `Copy from ${source.fetchedAt ? fmtLocalDate(source.fetchedAt) : 'an unknown date'}${source.error ? `. ${problemOf(source)}` : ''}`
  else if (source.errorCode === 'not-found' || source.errorCode === 'refused') text = problemOf(source)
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
