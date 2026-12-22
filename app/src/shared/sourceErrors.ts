/**
 * Short message for a build source error; the raw text stays available as a tooltip.
 * Matches the text thrown in main (http.ts, ipc.ts, providers/hsr/build-game8.ts): change them together.
 */
export function buildErrorMessage(error: string | undefined): string {
  // URLs are removed first: a slug containing "layout" or "format" is not a format change.
  const e = (error ?? '').replace(/https?:\/\/\S+/g, '')
  if (/HTTP 404|HTTP 410|not available on Game8/i.test(e)) return 'Page not found on Game8'
  if (/layout|\bformat\b|schema|build section/i.test(e)) return 'Page format changed'
  if (/disabled/i.test(e)) return 'Source disabled in Settings'
  return 'Source unreachable'
}
