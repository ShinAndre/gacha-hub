import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import * as cheerio from 'cheerio'
import { describe, expect, it } from 'vitest'
import {
  loadPage,
  MAX_ATTRIBUTES,
  MAX_DEPTH,
  MAX_ELEMENTS,
  mostAttributes
} from '../../src/main/providers/load-page'
import { readPageDate } from '../../src/main/providers/page-date'
import { parseGame8Tier } from '../../src/main/providers/hsr/tier-game8'
import { parsePocketgamerCodes } from '../../src/main/providers/hsr/codes-pocketgamer'
import { parseGame8Build, parseGame8BuildIndex } from '../../src/main/providers/hsr/build-game8'

const root = join(__dirname, '../..')
const files = (dir: string, end: string): string[] =>
  (readdirSync(join(root, dir), { recursive: true }) as string[])
    .filter((f) => f.endsWith(end))
    .map((f) => join(root, dir, f))
const timed = (task: () => unknown): number => {
  const start = performance.now()
  expect(task).toThrow(/^the page has more than/)
  return performance.now() - start
}

describe('loadPage', () => {
  it.each([
    ['plain nesting', '<b>'.repeat(300_000)],
    ['blocks', '<div>'.repeat(300_000)],
    ['end tags that close nothing', '<div><object></div>'.repeat(100_000)],
    ['tables in cells', '<table><td>'.repeat(100_000)],
    [
      'formatting that each paragraph opens again',
      Array.from({ length: 150 }, (_, i) => `<b a=${i}>`).join('') + '<p>x</p>'.repeat(100_000)
    ],
    ['very many elements', '<i></i>'.repeat(300_000)]
  ])('refuses a page with %s at once', (_, html) => {
    expect(timed(() => loadPage(html))).toBeLessThan(1500)
  })

  const many = (n: number, value = ''): string =>
    Array.from({ length: n }, (_, i) => ` a${i}${value}`).join('')
  it.each([
    ['one tag', `<p${many(80_000)}>`],
    ['an end tag', `<p></p${many(80_000)}>`],
    ['a tag that never ends', `<p${many(80_000)}`],
    ['values with the end of a tag in them', `<p${many(80_000, '=">"')}>`],
    [
      'a tag after a comment that hides its start',
      `<!-- <i b=" --><p${many(300)} c='">'${many(80_000)}>`
    ]
  ])('refuses 80,000 attributes in %s at once', (_, html) => {
    expect(timed(() => loadPage(html))).toBeLessThan(500)
  })

  it('is quick on the largest text with as many attributes as allowed', () => {
    const tag = `<p${many(MAX_ATTRIBUTES)}></p${many(MAX_ATTRIBUTES - 1)}>`
    const start = performance.now()
    loadPage(tag.repeat(Math.floor((3 * 1024 * 1024) / tag.length)))
    expect(performance.now() - start).toBeLessThan(5000)
  })

  it('never counts fewer attributes than the parser finds', () => {
    let seed = 1
    const random = (n: number): number => (seed = (seed * 48271) % 2147483647) % n
    const bits = [
      '<p',
      '</p',
      '<a',
      '>',
      ' ',
      '/',
      '=',
      '"',
      "'",
      'a',
      'b',
      'c',
      '\n',
      '<!--',
      '-->',
      '<script',
      '</script',
      '<title>',
      '</title>'
    ]
    for (let i = 0; i < 3000; i++) {
      const html = Array.from({ length: 30 }, () => bits[random(bits.length)]).join('')
      const $ = cheerio.load(html)
      const found = $('*')
        .toArray()
        .map((e) => Object.keys($(e).attr() ?? {}).length)
      expect(mostAttributes(html), html).toBeGreaterThanOrEqual(Math.max(...found))
    }
  })

  it('leaves room for the pages of the sources, and reads them like cheerio', () => {
    for (const file of files('fixtures', '.html')) {
      const html = readFileSync(file, 'utf8')
      const $ = loadPage(html, { sourceCodeLocationInfo: true })
      expect($.html()).toBe(cheerio.load(html).html())
      expect(mostAttributes(html) * 4).toBeLessThan(MAX_ATTRIBUTES)
      expect($('*').length * 5).toBeLessThan(MAX_ELEMENTS)
      expect(
        Math.max(
          ...$('*')
            .toArray()
            .map((e) => $(e).parents().length)
        ) * 5
      ).toBeLessThan(MAX_DEPTH)
    }
    // every page twice: longer than the others when the computer is busy
  }, 20_000)

  it('protects every reader of pages', () => {
    const hostile = `<html><h1>x</h1>${'<b>'.repeat(50_000)}</html>`
    for (const read of [readPageDate, parseGame8Tier, parsePocketgamerCodes, parseGame8BuildIndex])
      expect(() => read(hostile)).toThrow(/nested elements/)
    expect(() => parseGame8Build(hostile, '1005', 'https://x.test/')).toThrow(/nested elements/)
    const direct = files('src', '.ts').filter((f) =>
      /cheerio\.load\(|\bload\(.*cheerio/.test(readFileSync(f, 'utf8'))
    )
    expect(direct.map((f) => f.replace(/.*[\\/]/, ''))).toEqual(['load-page.ts'])
  })
})
