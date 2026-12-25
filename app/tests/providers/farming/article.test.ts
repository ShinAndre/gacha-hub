import { afterEach, describe, expect, it, vi } from 'vitest'
import { HttpError } from '../../../src/main/http'
import { readGuide } from '../../../src/main/providers/farming'
import { firstSentences, readArticle } from '../../../src/main/providers/farming/article'

const page = (body: string): string => `<html><body><div class="box">${body}</div></body></html>`
const read = (body: string): ReturnType<typeof readArticle> =>
  readArticle('Test', page(body), '.box')

afterEach(() => vi.restoreAllMocks())

describe('readArticle', () => {
  it('keeps headings, texts, lists and tables', () => {
    expect(
      read(
        `<h2>Gems</h2><p>Play <b>daily</b> .</p><ul><li>One</li><li>Two</li></ul>
         <table><tr><th>Way</th><th>Gems</th></tr><tr><td>Daily</td><td>60</td></tr></table>`
      )
    ).toEqual([
      {
        title: 'Gems',
        level: 2,
        text: 'Play daily.',
        list: ['One', 'Two'],
        tables: [{ head: ['Way', 'Gems'], rows: [['Daily', '60']] }]
      }
    ])
  })
  it('leaves out what only leads elsewhere: links, menus of the page, related guides', () => {
    expect(
      read(
        `<h2>Gems</h2><p><a href="/x">All the gems</a></p>
         <p>Click on a link in the table below to jump to that section!</p>
         <table><tr><th colspan="2">Where to</th></tr>
           <tr><td><a href="#a">Daily</a></td><td><a href="#b">Weekly</a></td></tr></table>
         <p>Real text.</p><h2>Related Guides</h2><p>Other</p>`
      )
    ).toEqual([{ title: 'Gems', level: 2, text: 'Real text.' }])
  })
  it('drops empty headings but keeps one above its own parts', () => {
    expect(
      read('<h2>Empty</h2><h2>How</h2><h3>Daily</h3><p>Do it.</p><h3>Nothing</h3>').map(
        (s) => s.title
      )
    ).toEqual(['How', 'Daily'])
  })
  it('reads a small icon as its word, once, and never a large picture', () => {
    const icon = '<img alt="Gem" width="20">'
    expect(read(`<h2>A</h2><p>600 ${icon}</p>`)[0].text).toBe('600 Gem')
    expect(read(`<h2>A</h2><p>600 ${icon} <a>Gem</a></p>`)[0].text).toBe('600 Gem')
    expect(read('<h2>A</h2><p><img alt="Banner" width="600">Text.</p>')[0].text).toBe('Text.')
  })
  it('separates the lines of a cell', () => {
    const [s] = read(
      '<h2>A</h2><table><tr><th>Time</th><td>1 for 6 Minutes<hr>240 for 24 Hours</td></tr></table>'
    )
    expect(s.tables?.[0].rows).toEqual([['Time', '1 for 6 Minutes 240 for 24 Hours']])
  })
  it('throws when there is no text, so that the saved copy is kept', () => {
    expect(() => read('<h2>A</h2>')).toThrow(/no text in the article/)
    expect(() => readArticle('Test', page('<h2>A</h2><p>B</p>'), '.other')).toThrow(/no text/)
  })
})

describe('firstSentences', () => {
  it('keeps whole sentences up to the limit', () => {
    expect(firstSentences('One. Two. Three.', 10)).toBe('One. Two.')
    expect(firstSentences('An E.G.O of 3.0 helps. More of it.', 25)).toBe('An E.G.O of 3.0 helps.')
    expect(firstSentences('Costs 1.5 gems. More.', 16)).toBe('Costs 1.5 gems.')
  })
  it('cuts at a word when the first sentence is too long', () => {
    expect(firstSentences('a long sentence without an end', 12)).toBe('a long…')
  })
})

describe('readGuide', () => {
  const site = { name: 'Test', base: 'https://x.test/', root: '.box' }
  const good = page('<h2>A</h2><p>B.</p>')
  const guide = (get: (url: string) => Promise<string>): ReturnType<typeof readGuide> =>
    readGuide(
      site,
      [
        ['One', 'premium', '1'],
        ['Two', 'routine', '2']
      ],
      get
    )

  it('a page that is gone stays as a link', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { pages } = await guide(async (url) => {
      if (url.endsWith('2')) throw new HttpError('HTTP 404', url, 404)
      return good
    })
    expect(pages.map((p) => [p.url, p.sections.length])).toEqual([
      ['https://x.test/1', 1],
      ['https://x.test/2', 0]
    ])
  })
  it('throws when the site does not answer, or when no page can be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const down = new HttpError('HTTP 503', 'https://x.test/2', 503)
    await expect(
      guide(async (url) => (url.endsWith('2') ? Promise.reject(down) : good))
    ).rejects.toBe(down)
    await expect(guide(async () => page('changed'))).rejects.toThrow(/no text/)
  })
})
