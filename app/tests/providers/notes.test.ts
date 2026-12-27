import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseAkPocketgamerTier } from '../../src/main/providers/ak/tier-pocketgamer'
import { parseAkPocketTacticsTier } from '../../src/main/providers/ak/tier-pockettactics'
import { parseCznGame8Tier } from '../../src/main/providers/czn/tier-game8'
import { parseCznPocketgamerTier } from '../../src/main/providers/czn/tier-pocketgamer'
import { parseEfGame8Tier } from '../../src/main/providers/ef/tier-game8'
import { parseEfPocketgamerTier } from '../../src/main/providers/ef/tier-pocketgamer'
import { parseBeebomTier } from '../../src/main/providers/hsr/tier-beebom'
import { parseGame8Tier } from '../../src/main/providers/hsr/tier-game8'
import { parseLcPocketgamerTier } from '../../src/main/providers/lc/tiers'
import type { KnownNames } from '../../src/main/providers/known-names'
import { providersFor } from '../../src/main/providers/registry'
import { parseSpGame8Tier } from '../../src/main/providers/sp/tier-game8'
import { parseSpPocketgamerTier } from '../../src/main/providers/sp/tier-pocketgamer'
import { RefusedError, type AcceptNote } from '../../src/main/providers/tier-label'
import { parseWwGame8Tier, parseWwPocketgamerTier } from '../../src/main/providers/ww/tiers'
import { parseZzzGame8Tier } from '../../src/main/providers/zzz/tier-game8'
import { parseZzzPocketTacticsTier } from '../../src/main/providers/zzz/tier-pockettactics'
import { GAMES } from '../../src/shared/games'
import { normalizeName } from '../../src/shared/names'
import type { TierList } from '../../src/shared/types'

const warn = vi.spyOn(console, 'warn')
beforeEach(() => void warn.mockReset().mockImplementation(() => {}))
afterEach(() => void warn.mockReset())

type Parse = (html: string, known?: KnownNames, acceptNote?: AcceptNote) => TierList
/** Provider, its parser, its page, and a text of the page inside the list. */
const SOURCES: [string, Parse, string, RegExp][] = [
  ['hsr.tier.game8', parseGame8Tier, 'hsr/game8-tier', /Star Rail - Kafka/],
  ['hsr.tier.beebom', parseBeebomTier, 'hsr/beebom-tier', /Kafka,/],
  ['zzz.tier.game8', parseZzzGame8Tier, 'zzz/game8-tier', /alt="Remielle"/],
  ['zzz.tier.pockettactics', parseZzzPocketTacticsTier, 'zzz/pockettactics-tier', /<table/],
  ['ef.tier.game8', parseEfGame8Tier, 'ef/game8-tier', /alt="Arknights Endfield - Arcane"/],
  ['ef.tier.pocketgamer', parseEfPocketgamerTier, 'ef/pocketgamer-tier', /ch-si\.jpg/],
  ['ak.tier.pocketgamer', parseAkPocketgamerTier, 'ak/pocketgamer-tier', /Croissant/],
  ['ak.tier.pockettactics', parseAkPocketTacticsTier, 'ak/pockettactics-tier', /Croissant/],
  ['sp.tier.game8', parseSpGame8Tier, 'sp/game8-tier', />Best Supports</],
  ['sp.tier.pocketgamer', parseSpPocketgamerTier, 'sp/pocketgamer-tier', /Captain Kaboom/],
  ['czn.tier.game8', parseCznGame8Tier, 'czn/game8-tier', /alt="C Rank"/],
  ['czn.tier.pocketgamer', parseCznPocketgamerTier, 'czn/pocketgamer-tier', /class="list-entry"/],
  ['lc.tier.pocketgamer', parseLcPocketgamerTier, 'lc/tier-pocketgamer', /S\+ Tier/],
  ['ww.tier.game8', parseWwGame8Tier, 'ww/game8-tier', /alt="Shorekeeper Icon"/],
  ['ww.tier.pocketgamer', parseWwPocketgamerTier, 'ww/pocketgamer-tier', /Hsin/]
]

it('covers every tier list of the app', () => {
  const ids = GAMES.flatMap((g) => providersFor(g.id))
    // the lists the app makes itself have the ids of the characters
    .filter((p) => p.kind === 'tier' && !p.id.endsWith('.calculated'))
    .map((p) => p.id)
  // the names of these are links or fields of their own: nothing of their text is guessed
  const linked = [
    'fgo.tier.gachagg',
    'fgo.tier.gamepress',
    'lc.tier.gachagg',
    'op.tier.gachagg',
    'op.tier.outerpedia',
    'ww.tier.gachagg'
  ]
  expect([...SOURCES.map(([id]) => id), ...linked].sort()).toEqual(ids.sort())
})

describe.each(SOURCES)('a note in the list of %s', (id, parse, file, inside) => {
  const html = readFileSync(join(__dirname, `../../fixtures/${file}.html`), 'utf8')
  const list = parse(html)
  const rated = list.modes[0].entries[0].sourceName
  const names = list.modes.flatMap((m) => m.entries.map((e) => normalizeName(e.sourceName)))
  const known: KnownNames = new Map([['nobody', 'x'], ...names.map((n) => [n, n] as const)])
  const withNote = (note: string): string => {
    const at = html.search(inside)
    expect(at).toBeGreaterThan(0)
    // these two pages have a section per tier instead of a row
    if (id === 'czn.tier.pocketgamer')
      return html.replace(
        '<div class="list-entry">',
        `<div class="list-entry"><h3>Note</h3><ul><li>${note}</li></ul></div>$&`
      )
    if (id === 'lc.tier.pocketgamer') {
      const next = html.indexOf('</ul>', at) + '</ul>'.length
      return `${html.slice(0, next)}<h3>Note</h3><ul><li>${note}</li></ul>${html.slice(next)}`
    }
    const end = html.indexOf('</table>', at)
    return `${html.slice(0, end)}<tr><th>Note</th><td>${note}</td></tr>${html.slice(end)}`
  }

  it('is refused when it names a character no tier has, until it is accepted', () => {
    const page = withNote('Nobody coming soon')
    expect(() => parse(page, known)).toThrow(RefusedError)
    const acceptNote = vi.fn(() => true)
    expect(parse(page, known, acceptNote)).toEqual(list)
    expect(acceptNote).toHaveBeenCalledExactlyOnceWith(
      expect.stringMatching(/^(note \| )?nobody coming soon$/)
    )
  })
  it('is skipped and logged when it names a rated character', () => {
    expect(parse(withNote(`${rated} moved up`), known)).toEqual(list)
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(`${rated} moved up`))
  })
})
