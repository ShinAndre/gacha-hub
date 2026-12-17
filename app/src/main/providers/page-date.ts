import { parseSourceDate } from '../../shared/freshness'

/**
 * Date a page declares for its last update: JSON-LD/meta `dateModified` first,
 * then a visible label ("Last updated on: …", "Updated: …"). ISO UTC or undefined.
 */
export function readPageDate(html: string): string | undefined {
  const ld = /"dateModified"\s*:\s*"([^"]+)"/.exec(html)
  const fromLd = parseSourceDate(ld?.[1])
  if (fromLd) return fromLd
  const label = /(?:Last updated on|Updated)\s*:\s*([A-Za-z]+\.? \d{1,2},? \d{4})/i.exec(html)
  return parseSourceDate(label?.[1])
}

export const MIN_ENTRIES = 20
