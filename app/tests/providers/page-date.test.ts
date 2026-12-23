import { describe, expect, it } from 'vitest'
import { readPageDate, requireEntries } from '../../src/main/providers/page-date'

const ld = (data: unknown): string =>
  `<script type="application/ld+json">${JSON.stringify(data)}</script>`
const page = (head: string, body = ''): string =>
  `<html><head>${head}</head><body>${body}</body></html>`
const day = (d: string | undefined): string | undefined => d?.slice(0, 10)

describe('readPageDate', () => {
  it("takes the article's own date, not those nested in it or of other pages", () => {
    const own = { '@type': 'Article', url: 'https://a.test/x', dateModified: '2026-12-07' }
    const comment = { '@type': 'Comment', dateModified: '2026-12-20' }
    const other = { '@type': 'Article', url: 'https://a.test/other', dateModified: '2026-12-21' }
    const canonical = '<link rel="canonical" href="https://a.test/x">'
    expect(
      day(readPageDate(page(canonical + ld([other, comment, { ...own, comment: [comment] }]))))
    ).toBe('2026-12-07')
    expect(readPageDate(page(canonical + ld(other)))).toBeUndefined()
    expect(
      day(
        readPageDate(
          page(ld({ '@graph': [{ '@type': 'WebPage', dateModified: '2026-12-08' }, own] }))
        )
      )
    ).toBe('2026-12-07')
  })

  it('an anchor or a final slash does not make it another page', () => {
    const canonical = '<link rel="canonical" href="https://a.test/x">'
    for (const url of [
      'https://a.test/x/',
      'https://a.test/x#article',
      'https://a.test/x/#article'
    ])
      expect(
        day(
          readPageDate(
            page(canonical + ld({ '@type': 'Article', url, dateModified: '2026-12-07' }))
          )
        )
      ).toBe('2026-12-07')
    expect(
      readPageDate(
        page(
          canonical +
            ld({ '@type': 'Article', url: 'https://a.test/x?p=2', dateModified: '2026-12-07' })
        )
      )
    ).toBeUndefined()
  })

  it('then the meta tag, then the itemprop', () => {
    const time = '<h1>T</h1><time itemprop="dateModified" datetime="2026-12-02T00:00:00Z"></time>'
    const meta = '<meta property="article:modified_time" content="2026-12-03T00:00:00Z">'
    expect(day(readPageDate(page(`${ld('broken').replace('"broken"', '{')}${meta}`, time)))).toBe(
      '2026-12-03'
    )
    expect(day(readPageDate(page('', time)))).toBe('2026-12-02')
  })

  it('then the label under the title, never one in comments, related articles or the text', () => {
    const elsewhere = `<div class="comments">Updated: December 20, 2026</div>
      <aside><h1>Related</h1><time itemprop="dateModified" datetime="2026-12-21">Last updated on: December 21, 2026</time></aside>
      <h2>Changes</h2><p>Updated: December 22, 2026</p>`
    const label = '<p>Last updated on: December 7, 2026</p>'
    expect(day(readPageDate(page('', `<h1>T</h1>${label}${elsewhere}`)))).toBe('2026-12-07')
    expect(readPageDate(page('', `<h1>T</h1>${elsewhere}`))).toBeUndefined()
    expect(readPageDate(page('', label))).toBeUndefined()
  })

  it('reads "Updated on" with an ordinal day, as PocketGamer writes it', () => {
    const at = (label: string): string | undefined =>
      readPageDate(page('', `<h1>T</h1><p>${label}</p><h2>S</h2>`))
    expect(at('Updated on December 15th, 2026 - checked')).toBe('2026-12-15T00:00:00.000Z')
    expect(at('Updated on June 1st, 2026')).toBe('2026-06-01T00:00:00.000Z')
    expect(
      readPageDate(page('', '<h1>T</h1><h2>S</h2><p>Updated on June 1st, 2026</p>'))
    ).toBeUndefined()
  })

  it('datePublished counts only without dateModified and without a label', () => {
    const article = { '@type': 'NewsArticle', datePublished: '2026-12-16T10:00:00Z' }
    const label = '<h1>T</h1><p>Updated on December 18th, 2026</p>'
    expect(readPageDate(page(ld(article)))).toBe('2026-12-16T10:00:00.000Z')
    expect(day(readPageDate(page(ld(article), label)))).toBe('2026-12-18')
    expect(day(readPageDate(page(ld({ ...article, dateModified: '2026-12-17' }), label)))).toBe(
      '2026-12-17'
    )
    expect(readPageDate(page(ld([{ ...article, '@type': 'Comment' }])))).toBeUndefined()
    const canonical = '<link rel="canonical" href="https://a.test/x">'
    expect(
      readPageDate(page(canonical + ld({ ...article, url: 'https://a.test/other' })))
    ).toBeUndefined()
  })

  it('a page whose body has a comment class is still read', () => {
    const html = '<body class="comments-open"><h1>T</h1><p>Updated: December 7, 2026</p></body>'
    expect(day(readPageDate(html))).toBe('2026-12-07')
  })
})

describe('requireEntries', () => {
  it('throws below the minimum, naming the source', () => {
    expect(() => requireEntries('Game8', 40, 40)).not.toThrow()
    expect(() => requireEntries('Game8', 39, 40)).toThrow(
      'Game8: 39 entries in the tier list, expected at least 40 (layout changed?)'
    )
  })
})
