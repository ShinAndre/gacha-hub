import { describe, expect, it, vi } from 'vitest'
import { readGame8Tables } from '../../src/main/providers/game8-tier'

const row = (tier: string, names: string[]): string =>
  `<tr><th>${tier}</th><td>${names.map((n) => `<a class="a-link" href="/x"><img alt="${n}"></a>`).join('')}</td></tr>`
const table = (header: string, rows: string): string =>
  `<table><tr><th>Tier</th><th>${header}</th></tr>${rows}</table>`
const spec = (header: RegExp, mode: string): Parameters<typeof readGame8Tables>[1][number] => ({
  header,
  mode,
  nameFromAlt: (alt) => alt.replace(/^Game -\s*/, '')
})

describe('readGame8Tables', () => {
  it('reads the tier from the picture or the text of the row header', () => {
    const page = table(
      'Agents',
      row('<img alt="Tier 0">', ['Game - A']) +
        row('<img alt="Tier 1+">', ['B']) +
        row('<img alt="S+ Tier"> Tier 1.5', ['C']) +
        row('SS Tier', ['D']) +
        row('A Rank', ['E'])
    )
    const [mode] = readGame8Tables(page, [spec(/^Tier Agents$/, 'Overall')])
    expect(mode.tiers).toEqual(['T0', 'T1+', 'S+', 'SS', 'A'])
    expect(mode.entries.map((e) => [e.sourceName, e.tier])).toEqual([
      ['A', 'T0'],
      ['B', 'T1+'],
      ['C', 'S+'],
      ['D', 'SS'],
      ['E', 'A']
    ])
  })

  it('gives the modes in the order asked for', () => {
    const page = table('Stun', row('S Tier', ['A'])) + table('All', row('S Tier', ['B']))
    const specs = [spec(/^Tier All$/, 'Overall'), spec(/^Tier Stun$/, 'Stun')]
    expect(readGame8Tables(page, specs).map((m) => m.mode)).toEqual(['Overall', 'Stun'])
  })

  it('throws when a mode asked for is missing or empty', () => {
    const page =
      table('All', row('S Tier', ['B'])) + table('Empty', '<tr><th>S Tier</th><td>-</td></tr>')
    const all = spec(/^Tier All$/, 'Overall')
    expect(() => readGame8Tables(page, [all, spec(/^Tier Gone$/, 'Gone')])).toThrow(/Game8.*Gone/)
    expect(() => readGame8Tables(page, [all, spec(/^Tier Empty$/, 'Empty')])).toThrow(
      /Game8.*Empty/
    )
  })

  it.each(['', '<img alt="">', '<img alt=""> Tier 1', '<img alt="Icon"> S Tier', 'Best', 'Tier'])(
    'throws when the label over characters is "%s"',
    (label) => {
      const page = table('All', row('S Tier', ['A']) + row(label, ['B']))
      expect(() => readGame8Tables(page, [spec(/^Tier All$/, 'Overall')])).toThrow(
        /Game8.*tier label/
      )
    }
  )

  it('keeps one or two characters without a name in their tier and refuses more', () => {
    const page = (n: number): string =>
      table('All', row('S Tier', ['A']) + row('A Tier', Array(n).fill('Game - ')))
    const specs = [spec(/^Tier All$/, 'Overall')]
    expect(readGame8Tables(page(2), specs)[0].entries.slice(1)).toEqual(
      Array(2).fill({ characterId: null, sourceName: 'Name missing at the source', tier: 'A' })
    )
    expect(() => readGame8Tables(page(3), specs)).toThrow(/Game8.*3/)
  })

  it('counts each link once by its first picture with a text, and pictures without a link', () => {
    const link = (...alts: string[]): string =>
      `<a href="/x">${alts.map((a) => `<img alt="${a}">`).join('')}</a>`
    const cell = `${link('Game - A', 'NEW')}${link('', 'B')}<img alt="C"><span><img alt="D"></span>${link('', '')}`
    const page = table('All', `<tr><th>S Tier</th><td>${cell}</td></tr>`)
    expect(
      readGame8Tables(page, [spec(/^Tier All$/, 'Overall')])[0].entries.map((e) => e.sourceName)
    ).toEqual(['A', 'B', 'C', 'D', 'Name missing at the source'])
  })

  it('takes the picture that names a known character before a badge', () => {
    const link = (...alts: string[]): string =>
      `<a href="/x">${alts.map((a) => `<img alt="${a}">`).join('')}</a>`
    const page = table(
      'All',
      `<tr><th>S Tier</th><td>${link('NEW', 'Game - Red Rose')}${link('NEW', 'Stranger')}</td></tr>`
    )
    const names = (known?: Map<string, string>): string[] =>
      readGame8Tables(page, [spec(/^Tier All$/, 'Overall')], known)[0].entries.map(
        (e) => e.sourceName
      )
    expect(names(new Map([['redrose', '1']]))).toEqual(['Red Rose', 'NEW'])
    expect(names()).toEqual(['NEW', 'NEW'])
  })

  it('throws for a tier with a blank cell, "-" is an empty tier', () => {
    const page = (cell: string): string =>
      table('All', `${row('S Tier', ['A'])}<tr><th>A Tier</th><td>${cell}</td></tr>`)
    const specs = [spec(/^Tier All$/, 'Overall')]
    expect(readGame8Tables(page(' - '), specs)[0].tiers).toEqual(['S'])
    expect(() => readGame8Tables(page(' '), specs)).toThrow(/Game8.*"A".*blank/)
    expect(() => readGame8Tables(page('Seele, Blade'), specs)).toThrow(/Game8.*"A"/)
  })

  it('throws when the page ends inside the table, not when it ends later', () => {
    const page = table('All', row('S Tier', ['A']))
    const read = (html: string): unknown => readGame8Tables(html, [spec(/^Tier All$/, 'Overall')])
    expect(() => read(page.replace('</table>', ''))).toThrow(/Game8.*not closed/)
    expect(read(`${page}<table><tr>`)).toEqual(read(page))
  })

  describe('with the roster', () => {
    const known = new Map([
      ['redrose', '1'],
      ['kafka', '2'],
      ['seele', '3']
    ])
    const all = [spec(/^Tier All$/, 'Overall')]
    const img = (alt: string): string => `<img alt="${alt}">`
    const link = (...alts: string[]): string => `<a href="/x">${alts.map(img).join('')}</a>`
    const cell = (html: string, label = 'S Tier'): string =>
      `<tr><th>${label}</th><td>${html}</td></tr>`
    const read = (rows: string, accept?: () => boolean): string[] =>
      readGame8Tables(table('All', rows), all, known, accept)[0].entries.map((e) => e.sourceName)

    it('ignores a picture without a link next to linked ones, unless it names a known character', () => {
      expect(read(cell(link('Kafka') + img('NEW') + img('') + img('Seele')))).toEqual([
        'Kafka',
        'Seele'
      ])
      expect(read(cell(img('Kafka') + img('Newcomer')))).toEqual(['Kafka', 'Newcomer'])
    })
    it('keeps every known character of one link, each once', () => {
      expect(read(cell(link('NEW', 'Kafka', 'Seele', 'kafka')))).toEqual(['Kafka', 'Seele'])
    })
    it('reads the first table with pictures of characters, and checks blank tiers only there', () => {
      const legend = table('All', cell('') + cell(img('Sword'), 'Best'))
      const page = legend + table('All', cell(link('Kafka')))
      expect(readGame8Tables(page, all, known)[0].entries.map((e) => e.sourceName)).toEqual([
        'Kafka'
      ])
      expect(() => read(cell(link('Kafka')) + cell('', 'A Tier'))).toThrow(/"A".*blank/)
    })
    it('a text row without a tier is logged, and refused when it names a character no tier has', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      expect(read(cell(link('Kafka')) + cell('Kafka moved up, often', 'Note'))).toEqual(['Kafka'])
      expect(warn).toHaveBeenCalledOnce()
      const rows = cell(link('Kafka')) + cell('Seele', 'Best')
      expect(() => read(rows)).toThrow(/Game8.*unreadable/)
      expect(read(rows, () => true)).toEqual(['Kafka'])
      warn.mockRestore()
    })
    it('a text row may name a character that another mode rates', () => {
      const page =
        table('All', cell(link('Kafka'))) +
        table('Stun', cell(link('Seele')) + cell('See Kafka', 'Note'))
      expect(readGame8Tables(page, [...all, spec(/^Tier Stun$/, 'Stun')], known)).toHaveLength(2)
    })
  })

  it('skips rows without characters, and takes no picture address', () => {
    const page = table('All', row('Note', []) + row('S Tier', ['B']))
    expect(readGame8Tables(page, [spec(/^Tier All$/, 'Overall')])).toEqual([
      {
        mode: 'Overall',
        tiers: ['S'],
        entries: [{ characterId: null, sourceName: 'B', tier: 'S' }]
      }
    ])
  })
})
