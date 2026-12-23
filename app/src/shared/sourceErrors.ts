import type { SourceErrorCode } from './types'

const MESSAGES: Record<SourceErrorCode, string> = {
  'not-found': 'Page not found on Game8',
  refused: 'Refused by the source',
  layout: 'Page format changed',
  disabled: 'Source disabled in Settings',
  unreachable: 'Source unreachable'
}

/** Short message for a build source error; the raw text stays available as a tooltip. */
export function buildErrorMessage(code: SourceErrorCode | undefined): string {
  return MESSAGES[code ?? 'unreachable']
}
