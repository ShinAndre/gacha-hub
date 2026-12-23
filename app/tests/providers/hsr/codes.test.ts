import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { hsrCodesHoyo, parseHoyoCodes } from '../../../src/main/providers/hsr/codes-hoyo'
import {
  hsrCodesPocketgamer,
  parsePocketgamerCodes
} from '../../../src/main/providers/hsr/codes-pocketgamer'
import { providersFor } from '../../../src/main/providers/registry'

const fx = (f: string): string => readFileSync(join(__dirname, '../../../fixtures/hsr', f), 'utf8')

describe('parseHoyoCodes', () => {
  const r = parseHoyoCodes(JSON.parse(fx('hoyo-codes.json')))
  it('has active codes', () => {
    expect(r.source).toBe('hoyo-codes')
    expect(r.active.length).toBeGreaterThan(0)
    expect(r.active.some((c) => c.code === 'STARRAILGIFT')).toBe(true)
  })
  it('non-OK status goes to expired', () => {
    const x = parseHoyoCodes({
      codes: [
        { code: 'A', status: 'OK', rewards: 'r' },
        { code: 'B', status: 'NOT_OK', rewards: '' }
      ]
    })
    expect(x.active).toEqual([{ code: 'A', rewards: 'r' }])
    expect(x.expired).toEqual(['B'])
  })
  it('non-empty list with nothing parsable throws', () =>
    expect(() => parseHoyoCodes({ codes: [{}, 5] })).toThrow())
  it('a status that is no text, or none we know, is a changed format', () => {
    for (const status of [1, true, undefined, null])
      expect(() =>
        parseHoyoCodes({
          codes: [
            { code: 'A', status: 'OK' },
            { code: 'B', status }
          ]
        })
      ).toThrow(/status/)
    expect(() =>
      parseHoyoCodes({
        codes: [
          { code: 'A', status: 'ACTIVE' },
          { code: 'B', status: 'ENDED' }
        ]
      })
    ).toThrow(/status/)
    expect(
      parseHoyoCodes({
        codes: [
          { code: 'A', status: 'NOT_OK' },
          { code: 'B', status: 'ENDED' }
        ]
      }).expired
    ).toEqual(['A', 'B'])
    expect(parseHoyoCodes({ codes: [] }).active).toEqual([])
  })
  it('bad shape throws', () => expect(() => parseHoyoCodes({})).toThrow())
  it('schema validates', () => expect(() => hsrCodesHoyo.schema.parse(r)).not.toThrow())
})

describe('parsePocketgamerCodes', () => {
  const r = parsePocketgamerCodes(fx('pocketgamer-codes.html'))
  it('active and expired are arrays, active non-empty', () => {
    expect(r.source).toBe('PocketGamer')
    expect(Array.isArray(r.active)).toBe(true)
    expect(Array.isArray(r.expired)).toBe(true)
    expect(r.active.length).toBeGreaterThan(0)
    expect(r.active[0]).toEqual({
      code: 'NSJR3B97ZZ5X',
      rewards: '50 Stellar Jade, 10,000 Credits'
    })
  })
  it('expired codes parsed from text node', () => {
    expect(r.expired.length).toBeGreaterThan(0)
    expect(r.expired).toContain('FAREWELL')
  })
  it('source date and retired flag', () => {
    expect(r.sourceUpdated).toBe('2026-10-04')
    expect(r.retired).toBe(true)
  })
  it('takes the date only from the article, above the codes', () => {
    const codes = '<h2>Working codes</h2><ul><li><strong>ABC</strong> - 1</li></ul>'
    const upd = (d: number): string => `<p>Updated on December ${d}, 2026 - article retired</p>`
    const html = (head: string): string =>
      `<div class="related">${upd(1)}</div><article><h1>Codes</h1>${head}</article><div>${codes.replace('<ul>', '<div><ul>').replace('</ul>', '</ul></div>')}${upd(2)}</div></html>`
    const elsewhere = `<aside>${upd(3)}</aside><div class="comments">${upd(4)}</div><div class="related">${upd(5)}</div>`
    expect(parsePocketgamerCodes(html(elsewhere)).sourceUpdated).toBeUndefined()
    expect(parsePocketgamerCodes(html(elsewhere)).retired).toBeUndefined()
    expect(parsePocketgamerCodes(html(elsewhere + upd(6)))).toMatchObject({
      sourceUpdated: '2026-12-06',
      retired: true
    })
  })
  it('empty html throws', () => expect(() => parsePocketgamerCodes('')).toThrow())
  it('throws when the page is cut off, whatever codes it still has', () => {
    const page = fx('pocketgamer-codes.html')
    expect(() => parsePocketgamerCodes(page.slice(0, page.lastIndexOf('</html>')))).toThrow(
      /PocketGamer.*cut off/
    )
  })
  it('schema validates', () => expect(() => hsrCodesPocketgamer.schema.parse(r)).not.toThrow())
})

describe('registry', () => {
  it('registers both code providers', () => {
    const ids = providersFor('hsr').map((p) => p.id)
    expect(ids).toContain('hsr.codes.hoyo')
    expect(ids).toContain('hsr.codes.pocketgamer')
  })
})
