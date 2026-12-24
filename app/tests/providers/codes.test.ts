import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseBd2WikiCodes } from '../../src/main/providers/bd2/codes-wiki'
import { parseGachaggCodes } from '../../src/main/providers/codes-gachagg'
import { parseGame8Codes } from '../../src/main/providers/codes-game8'
import { parseCodeLists } from '../../src/main/providers/codes-lists'
import { parseHoyoCodes } from '../../src/main/providers/hsr/codes-hoyo'
import { endOfDay, endOfDayNear, saysNoCodes } from '../../src/main/providers/codes-shared'
import { providersFor } from '../../src/main/providers/registry'
import { GAMES } from '../../src/shared/games'
import { BUILD_SOURCES, KNOWN_SOURCES } from '../../src/shared/sources'

const fx = (f: string): string => readFileSync(join(__dirname, '../../fixtures', f), 'utf8')
const names = (r: { active: { code: string }[] }): string[] => r.active.map((c) => c.code)

describe('Game8 codes', () => {
  it('ZZZ: active and expired codes, with the region a code is for', () => {
    const r = parseGame8Codes(fx('zzz/game8-codes.html'))
    expect(names(r)).toEqual([
      '3BRINGER1202',
      'INKSHIFT34',
      'LEVELUP34',
      'HOLLOWRUN34',
      'ZZZ34SUNBRINGER',
      'ZZZHSRCOLLAB',
      'ZENLESSGIFT'
    ])
    expect(r.active[0].rewards).toBe('Polychrome x120 (Asia Server)')
    expect(r.active[1].rewards).toBe('Polychrome x20, Denny x2222')
    expect(r.expired).toContain('HOLLOWRUN33')
    expect(r.expired).not.toContain('HOLLOWRUN34')
    expect(r.sourceUpdated).toBe('2026-12-23T03:21:15.000Z')
  })
  it('Endfield: end date and "Only for PC Users"', () => {
    const r = parseGame8Codes(fx('ef/game8-codes.html'))
    expect(r.active.map((c) => [c.code, c.expires])).toEqual([
      ['AKEGACHAGAMING', '2027-12-31T23:59:59.000Z'],
      ['ZAU2SYXHWX5L4ZH', undefined],
      ['ENDFIELDGIFT', undefined],
      ['ENDFIELD4PC', undefined]
    ])
    expect(r.active[3].rewards).toMatch(/Arms INSP Kit x2 \(Only for PC Users\)$/)
    expect(r.expired).toContain('ENDFIELDSTEAM')
  })
  it('Chaos Zero Nightmare: a duration without the year', () => {
    const r = parseGame8Codes(fx('czn/game8-codes.html'))
    expect(r.active).toEqual([
      { code: 'ROAD2027MAP', rewards: 'Crystals x1,000', expires: '2026-12-31T23:59:59.000Z' }
    ])
    expect(r.expired).toContain('CZNNOVEMBERGIFT2')
  })
  const page = (body: string): string => `<html><body><h1>Codes</h1>${body}</body></html>`
  it('a page that says there are none is empty, one without its table is a changed layout', () => {
    const none = page('<h2>Active Codes</h2><p>There are currently no active codes.</p>')
    expect(parseGame8Codes(none).active).toEqual([])
    expect(() => parseGame8Codes(page('<h2>Active Codes</h2><p>See below</p>'))).toThrow(/layout/)
    expect(() => parseGame8Codes('<html><body><h2>Active')).toThrow(/cut off/)
  })
})

describe('Game8 codes: other ways to write the same page', () => {
  const table = (...codes: string[]): string =>
    `<table><tr><th>Code</th><th>Rewards</th></tr>${codes
      .map((c) => `<tr><td>${c}</td><td>Gems</td></tr>`)
      .join('')}</table>`
  const read = (body: string): ReturnType<typeof parseGame8Codes> =>
    parseGame8Codes(
      `<html><head><script type="application/ld+json">{"@type":"Article","dateModified":"2026-12-10T00:00:00Z"}</script></head><body><h1>Codes</h1>${body}</body></html>`
    )
  it('expired codes stay expired in a box, under a subheading, or marked one by one', () => {
    const r = read(
      `<h2>Active Codes</h2>${table('NEW1', 'GONE4 Expired 12/1/2026')}<h2>Expired Codes</h2><div>${table('GONE1')}</div><h3>Version 3.3 Codes</h3>${table('GONE2')}<h2>Codes for the Collab</h2>${table('NEW2')}`
    )
    expect(names(r)).toEqual(['NEW1', 'NEW2'])
    expect(r.expired).toEqual(['GONE4', 'GONE1', 'GONE2'])
  })
  it.each([
    ['Expires: December 12, 2026', '2026-12-12'],
    ['Expires 12/12/26', '2026-12-12'],
    ['Expires 12/12/2026 23:59 (UTC+8)', '2026-12-12'],
    ['Duration: Dec. 1 - Dec. 12', '2026-12-12'],
    ['Duration: December 1 - 12', '2026-12-12'],
    ['Duration: December 1st - 12th, 2026', '2026-12-12'],
    ['Duration: 12/01/2026 - 12/12/2026', '2026-12-12'],
    ['Duration: December 30 - January 5', '2027-01-05']
  ])('%s', (text, day) => {
    const [c] = read(`<h2>Active Codes</h2>${table(`ABC1 ${text}`)}`).active
    expect(c).toEqual({ code: 'ABC1', rewards: 'Gems', expires: `${day}T23:59:59.000Z` })
  })
  it('an end that cannot be read is shown in its own words; "TBA" is no end', () => {
    const r = read(
      `<h2>Active Codes</h2>${table('ABC1 Expires after the event', 'ABC2 Expires TBA')}`
    )
    expect(r.active).toEqual([
      { code: 'ABC1', rewards: 'Gems (Expires after the event)' },
      { code: 'ABC2', rewards: 'Gems' }
    ])
  })
})

it('hoyo-codes: rewards written for a machine are made readable', () => {
  const codes = [{ code: 'A', status: 'OK', rewards: 'Polychrome*60;Denny*6,666' }]
  expect(parseHoyoCodes({ codes }).active[0].rewards).toBe('Polychrome x60, Denny x6,666')
})

describe('gacha.gg codes', () => {
  it('working and expired codes with their rewards', () => {
    const r = parseGachaggCodes(fx('bd2/gachagg-codes.html'))
    expect(r.active).toEqual([
      { code: 'COFFEEWITHMASTER', rewards: '' },
      { code: 'BD2RADIOSANTA', rewards: '3 Draw Ticket' },
      { code: 'BD2RADIOWOLF', rewards: '3 Draw Ticket' },
      { code: '2026BD2DEC', rewards: '3 Draw Ticket' }
    ])
    expect(r.expired).toHaveLength(56)
    expect(r.expired).toContain('2026BD2NOV')
    expect(r.sourceUpdated).toBe('2026-12-23')
    expect(parseGachaggCodes(fx('sp/gachagg-codes.html')).active[1].rewards).toBe(
      '20,000 Ounces, 2 Science of All Things Vol. III, 2 Gold Bookmark of Simulation'
    )
  })
  it('codes reported but not confirmed are left out: on the page of Arknights they are of Endfield', () => {
    const html = fx('ak/gachagg-codes.html')
    expect(html).toContain('ENDFIELDGIFT')
    expect(parseGachaggCodes(html).active).toEqual([])
    expect(parseGachaggCodes(fx('ef/gachagg-codes.html')).expired).toContain('ENDFIELDSTEAM')
  })
  it('without the list and without saying there are none, the layout changed', () => {
    const html = fx('bd2/gachagg-codes.html').replace(/Working codes<\/h2>/, 'Codes</h2>')
    expect(() => parseGachaggCodes(html)).toThrow(/layout/)
  })
})

describe('codes in lists of an article', () => {
  it('PocketGamer', () => {
    const r = parseCodeLists('PocketGamer', fx('czn/pocketgamer-codes.html'))
    expect(r.active).toEqual([{ code: 'ROAD2027MAP', rewards: '1,000 Crystals' }])
    expect(r.expired).toHaveLength(22)
    expect(r.sourceUpdated).toBe('2026-12-20T00:00:00.000Z')
  })
  it('Pocket Tactics, whose expired codes follow a line of text', () => {
    const r = parseCodeLists('Pocket Tactics', fx('sp/pockettactics-codes.html'))
    expect(names(r)).toEqual(['SP1214', 'SP777', 'SILVERGIFT', 'SP888'])
    expect(r.expired).toEqual(['SILVERPALACE1214', 'JPOOH', 'SILVERPALACESPB'])
  })
  it('none at the moment, or a changed layout', () => {
    const page = (p: string): string =>
      `<html><body><h1>X</h1><h2>Active X codes</h2><p>${p}</p><h3>Expired</h3><ul><li>OLD1 - a</li></ul></body></html>`
    const r = parseCodeLists('S', page('No current active codes'))
    expect([r.active, r.expired]).toEqual([[], ['OLD1']])
    expect(() => parseCodeLists('S', page('Follow us for more'))).toThrow(/layout/)
  })
})

it('lists: expired codes are told by any title or line that says so', () => {
  const page = (body: string): string => `<html><body><h1>X</h1>${body}</body></html>`
  const old = '<ul><li>OLD1 - a</li></ul>'
  const none = '<h2>Active X codes</h2><p>There are no active codes.</p>'
  for (const title of ['<h2>X expired codes</h2>', '<p>Expired codes</p>', '<p>Expired codes:</p>'])
    expect(parseCodeLists('S', page(none + title + old))).toMatchObject({
      active: [],
      expired: ['OLD1']
    })
})

it('gacha.gg: a list under another title, of any level, is not of working codes', () => {
  const html = fx('ak/gachagg-codes.html')
  for (const h of ['h3', 'h4']) {
    const changed = html.replace(
      /<h2([^>]*)>([^<]*Reported[^<]*)<\/h2>/,
      (_, a, t) => `<${h}${a}>${t}</${h}>`
    )
    expect(changed).not.toBe(html)
    expect(parseGachaggCodes(changed).active).toEqual([])
  }
})

describe('browndust2.wiki codes', () => {
  it('active codes with the end of their window, and the expired ones', () => {
    const r = parseBd2WikiCodes(fx('bd2/wiki-codes.html'))
    expect(r.active).toHaveLength(8)
    expect(r.active.slice(0, 4).map((c) => [c.code, c.expires])).toEqual([
      ['2026BD2DEC', '2026-12-31T14:59:59.000Z'],
      ['BD2RADIOWOLF', '2026-12-31T23:59:59.000Z'],
      ['BD2RADIOSANTA', '2027-01-31T23:59:59.000Z'],
      ['COFFEEWITHMASTER', undefined]
    ])
    expect(r.expired).toContain('BD2UNZIPPED')
    expect(r.expired).toContain('2026BD2APR')
  })
})

describe('dates and phrases', () => {
  it('end of a day in the ways the sources write it', () => {
    for (const d of ['12/31/2027', '31 Dec 2027', 'December 31, 2027'])
      expect(endOfDay(d)).toBe('2027-12-31T23:59:59.000Z')
    expect(endOfDay('soon')).toBeUndefined()
  })
  it('a day without the year is the closest to the page date, also over New Year', () => {
    expect(endOfDayNear('January 5', '2026-12-20')).toBe('2027-01-05T23:59:59.000Z')
    expect(endOfDayNear('December 31', '2027-01-02')).toBe('2026-12-31T23:59:59.000Z')
  })
  it('knows how a page says that there are no codes', () => {
    expect(saysNoCodes('Unfortunately, there are currently no active Brown Dust 2 codes.')).toBe(
      true
    )
    expect(saysNoCodes('None confirmed at the moment.')).toBe(true)
    expect(saysNoCodes('Here are all the new codes')).toBe(false)
  })
})

it('every game has codes and builds, and the settings know each of its sources in the same order', () => {
  for (const { id } of GAMES) {
    const sources = providersFor(id).map((p) => ({ id: p.id, kind: p.kind, label: p.label }))
    // these have no provider: the account is read when it is linked, squads when a stage is opened, costs with a page
    const without = ['account', 'squads', 'costs']
    expect(KNOWN_SOURCES[id]?.filter((s) => !without.includes(s.kind))).toEqual(sources)
    expect(sources.some((s) => s.kind === 'codes')).toBe(true)
    expect(sources.some((s) => s.id === BUILD_SOURCES[id].index)).toBe(true)
  }
})
