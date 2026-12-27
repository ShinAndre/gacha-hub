import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { parseBanners, parseSkills, readBanners } from '../../../src/main/providers/banners/gachagg'
import { parseUpcoming } from '../../../src/main/providers/banners/game8'
import { parseAnnounced, type Posts } from '../../../src/main/providers/banners/hoyolab'
import { parseLimbusNews } from '../../../src/main/providers/banners/lc'
import { parseOpBanners } from '../../../src/main/providers/banners/op'
import { BannerReportSchema } from '../../../src/shared/schemas'

const read = (name: string): string =>
  readFileSync(join(__dirname, '../../../fixtures/banners', name), 'utf8')
const posts = (name: string): Posts['data']['list'] => (JSON.parse(read(name)) as Posts).data.list

describe('banners of gacha.gg', () => {
  it('reads those that run and those to come, with days, pictures and past names', () => {
    const { report } = parseBanners(read('ww.html'))
    expect(BannerReportSchema.parse(report)).toEqual(report)
    expect(report.sourceUpdated).toBe('2026-12-27')
    expect(report.banners).toHaveLength(8)
    expect(report.banners[0]).toMatchObject({
      people: [{ name: 'Rebecca' }],
      start: '2026-12-22',
      end: '2027-01-14',
      rerun: true
    })
    const last = report.banners.at(-1)
    expect(last).toEqual({
      people: [
        {
          name: 'Lucielle',
          picture: 'https://www.gacha.gg/img/wuthering-waves/chars/lucielle-icon.webp'
        }
      ],
      title: 'Version 4.0 Phase 2',
      start: '2027-01-14'
    })
  })
  it('reads several characters of a banner, who else has a better chance, and the name of a new form', () => {
    const { report } = parseBanners(read('hsr.html'))
    const collab = report.banners.find((b) => b.also)
    expect(collab?.people.map((p) => p.name)).toEqual(['Astra Yao', 'Ellen'])
    expect(collab?.also).toEqual(['Natasha', 'Hanya', 'Pela'])
    expect(report.banners.at(-1)?.people[0].name).toBe('Firefly • Afterflare')
  })
  it('reads a page with nothing to come', () => {
    const { report } = parseBanners(read('czn.html'))
    expect(report.banners).toEqual([
      { people: [expect.objectContaining({ name: 'Ethea' })], start: '2026-12-23' }
    ])
    expect(report.past).toContain('Dahlia')
  })
  it('fails on another page and on banners it cannot read', () => {
    expect(() => parseBanners('<html><h1>Codes</h1></html>')).toThrow(/layout/)
    const changed = read('ww.html')
      .replace(/From 14 January 2027/g, 'x')
      .replace(/22 December/g, 'y')
    expect(() => parseBanners(changed)).toThrow(/not read/)
  })
  it('reads the abilities, without levels and numbers', () => {
    const ellen = parseSkills(read('skills-hsr.html'))
    expect(ellen).toHaveLength(7)
    expect(ellen[0]).toEqual({
      name: 'Saw Teeth Trimming',
      kind: 'Basic ATK · Single Target',
      text: "Deals Ice DMG equal to 100% of Ellen's ATK to one designated enemy."
    })
    const rose = parseSkills(read('skills-sp.html'))
    expect(rose.map((s) => s.kind)).toEqual([
      'Basic Attack',
      'Skill',
      'Ultimate',
      'Tactical Assault',
      'Passive Skill'
    ])
    expect(rose[1].text).toMatch(/^Skill\nWhen Rose Petals are full/)
  })
  it('asks only for the pages of new characters, and keeps the abilities of last time when one fails', async () => {
    const asked: string[] = []
    const skills = [{ name: 'A', text: 'b' }]
    const saved = {
      source: 'gacha.gg',
      past: [],
      announced: [],
      banners: [{ people: [{ name: 'Lucielle', skills }] }]
    }
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const report = await readBanners(
      'wuthering-waves',
      async (url) => {
        asked.push(url)
        if (url.endsWith('/banners')) return read('ww.html')
        if (url.endsWith('/anna')) return read('skills-hsr.html')
        throw new Error('no answer')
      },
      saved
    )
    warn.mockRestore()
    expect(asked.map((u) => u.split('/').at(-1))).toEqual(['banners', 'anna', 'lucielle'])
    const of = (name: string): unknown =>
      report.banners.flatMap((b) => b.people).find((p) => p.name === name)?.skills
    expect(of('Anna')).toHaveLength(7)
    expect(of('Lucielle')).toEqual(skills)
    expect(of('Denia')).toBeUndefined()
  })
  it('does not take the page of the old form for that of the new one', async () => {
    const asked: string[] = []
    await readBanners('honkai-star-rail', async (url) => {
      asked.push(url)
      return url.endsWith('/banners') ? read('hsr.html') : read('skills-hsr.html')
    })
    expect(asked.some((u) => u.endsWith('/firefly'))).toBe(false)
  })
})

describe('characters announced on HoYoLAB', () => {
  it('takes the posts that present somebody, once each, with words and picture', () => {
    expect(parseAnnounced('hsr', posts('hoyolab-hsr.json')).map((a) => a.name)).toEqual([
      'Trailblazer: Finality',
      'Hearthlorn',
      'Firefly • Afterflare'
    ])
    const zzz = parseAnnounced('zzz', posts('hoyolab-zzz.json'))
    expect(zzz.map((a) => a.name)).toEqual(['Hugie', 'Cecilia'])
    expect(zzz[0]).toMatchObject({
      on: '2026-11-28',
      link: 'https://www.hoyolab.com/article/47586385',
      // the post with the words is a video: the picture is that of the other post
      picture: expect.stringMatching(/^https:\/\/upload-os-bbs\.hoyolab\.com\//),
      words: expect.stringContaining('Hugie Hermond')
    })
  })
})

describe('official news of Limbus Company', () => {
  it('has one banner per day, each until the next one, with the pictures of the announcement', () => {
    const before =
      '<item><title>2026.12.10 (KST) Spring Cultivation New Identity, E.G.O Preview</title></item>'
    const { banners, official } = parseLimbusNews(read('limbus.xml') + before)
    expect(official).toBe(true)
    expect(banners[0]).toMatchObject({ start: '2026-12-24', people: [] })
    expect(banners[0].end).toBeUndefined()
    expect(banners[0].pictures).toHaveLength(4)
    expect(banners[0].link).toMatch(/^https:\/\/store\.steampowered\.com\/news\//)
    expect(banners[1]).toMatchObject({ start: '2026-12-10', end: '2026-12-23' })
  })
  it('fails on something else', () => {
    expect(() => parseLimbusNews('<html></html>')).toThrow(/no news/)
  })
})

describe('banners of OUTERPLANE', () => {
  it('reads the runs and tells who was there before', () => {
    const { banners } = parseOpBanners([
      { id: '1', name: 'Luna', start: '2026-12-08', end: '2027-01-05' },
      { id: '1', name: 'Luna', start: '2025-12-08', end: '2026-01-05' }
    ])
    expect(banners[0]).toEqual({
      people: [{ name: 'Luna' }],
      start: '2026-12-08',
      end: '2027-01-05',
      rerun: true
    })
    expect(banners[1].rerun).toBeUndefined()
  })
  it('fails on days written in another way', () => {
    expect(() => parseOpBanners([{ name: 'Luna', start: '8 Dec', end: '' }])).toThrow()
  })
})

describe('characters to come on Game8', () => {
  const of = (game: string): ReturnType<typeof parseUpcoming> =>
    parseUpcoming(read(`game8-${game}.html`), 'https://game8.co/x')
  it('reads version, day and what is known of each', () => {
    expect(of('hsr')).toEqual([
      expect.objectContaining({ name: 'Firefly - Afterflare', expected: '2027-01-31' }),
      expect.objectContaining({ name: 'Finality Trailblazer', facts: '5-star · Wind · Finality' }),
      {
        name: 'Hearthlorn',
        version: '5.0, phase 2',
        expected: '2027-02-24',
        facts: '5-star · Physical · Harmony',
        link: 'https://game8.co/x'
      }
    ])
    expect(of('zzz').map((a) => [a.name, a.expected])).toEqual([
      ['Hugie', '2027-01-22'],
      ['Cecilia', '2027-01-22'],
      ['Sunbringer', '2026-12-02'],
      ['Robin', '2026-12-02'],
      ['Kafka', '2026-01-02'],
      ['Truvia', undefined],
      ['Serpico', undefined],
      ['The Storyteller', undefined]
    ])
    expect(of('czn').map((a) => [a.name, a.expected])).toEqual([
      ['Latiora', '2027-01-13'],
      ['Pathea', '2027-02-03'],
      ['Rinai', '2027-02-24']
    ])
  })
  it('leaves out who has no name yet', () => {
    expect(of('ef').map((a) => a.name)).toEqual(['Warfarin', 'M3'])
    expect(of('ww').map((a) => a.name)).toEqual(['April', 'Gordia', 'Cairn', 'IYA', 'Simulsys'])
    expect(of('ww')[0].version).toBe('4.1 to 4.4')
  })
  it('fails when the page no longer has that part', () => {
    const page = read('game8-ef.html').replace('Upcoming Characters in', 'Some Characters in')
    expect(() => parseUpcoming(page, 'x')).toThrow(/upcoming/)
  })
})
