import { describe, expect, it } from 'vitest'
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

  it('gives the modes in the order asked for and leaves out those that are missing or empty', () => {
    const page = table('Stun', row('S Tier', ['A'])) + table('All', row('S Tier', ['B'])) + table('Empty', row('S Tier', []))
    const specs = [spec(/^Tier All$/, 'Overall'), spec(/^Tier Empty$/, 'Empty'), spec(/^Tier Gone$/, 'Gone'), spec(/^Tier Stun$/, 'Stun')]
    expect(readGame8Tables(page, specs).map((m) => m.mode)).toEqual(['Overall', 'Stun'])
  })

  it('skips rows without a tier and pictures without a name, and takes no picture address', () => {
    const page = table('All', row('', ['A']) + row('S Tier', ['', 'Game - ', 'B']))
    expect(readGame8Tables(page, [spec(/^Tier All$/, 'Overall')])).toEqual([
      { mode: 'Overall', tiers: ['S'], entries: [{ characterId: null, sourceName: 'B', tier: 'S' }] }
    ])
  })
})
