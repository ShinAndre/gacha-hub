import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseGachaggBuild, parseGame8AnyBuild } from '../../src/main/providers/added/build'
import { parseCatalogue } from '../../src/main/providers/added/catalogue'
import {
  findFolder,
  forgetPages,
  isBuildsLink,
  isCodesLink,
  isTierLink,
  mostLinked
} from '../../src/main/providers/added/pages'
import { addedProviders, buildIndex, farmingEntries, spaced } from '../../src/main/providers/added'
import { extrasOf, parseOuterpedia } from '../../src/main/providers/added/elsewhere'
import {
  findRule,
  samplesOf,
  shapeOf,
  toCharacters,
  wholeFigure
} from '../../src/main/providers/added/roster'
import { parseGachaggTiers, parseGame8Tiers, tierOf } from '../../src/main/providers/added/tier'
import { parseGame8Codes } from '../../src/main/providers/codes-game8'
import type { Character } from '../../src/shared/types'

const page = (body: string, head = ''): string =>
  `<!DOCTYPE html><html><head>${head}</head><body>${body}</body></html>`
const NAMES = ['Aino', 'Bennett', 'Chasca', 'Danica', 'Emilie', 'Rover']
const chars: Character[] = NAMES.map((name) => ({
  id: name.toLowerCase(),
  game: 'x-test-game',
  name,
  rarity: 5,
  icon: 'https://www.gacha.gg/img/i.webp',
  art: 'https://www.gacha.gg/img/a.webp'
}))
const URL8 = 'https://game8.co/games/Test/archives/1'
const URLG = 'https://www.gacha.gg/test-game/tier-list'
const article = (body: string): string => page(`<div class="archive-style-wrapper">${body}</div>`)
const icons = (...names: string[]): string =>
  names.map((n) => `<a href="/games/Test/archives/9"><img alt="${n} Icon"></a>`).join('')

describe('catalogue', () => {
  const link = (slug: string, name: string, icon = `/img/games/${slug}-icon.webp`): string =>
    `<a href="/${slug}"><img src="${icon}"><span>${name}</span><span>Upcoming</span></a>`
  const many = Array.from({ length: 25 }, (_, i) => link(`game-${i}`, `Game ${i}`)).join('')

  it('lists the games with an icon, without badges, by name', () => {
    const games = parseCatalogue(page(link('zeta', 'Zeta') + many + link('alpha', 'Alpha')))
    expect(games).toHaveLength(27)
    expect(games[0]).toEqual({
      id: 'x-alpha',
      name: 'Alpha',
      icon: 'https://www.gacha.gg/img/games/alpha-icon.webp'
    })
    expect(games.at(-1)?.name).toBe('Zeta')
  })
  it('leaves out the games of the app and what is no game', () => {
    const games = parseCatalogue(
      page(many + link('arknights', 'Arknights') + '<a href="/revenue">Revenue</a>')
    )
    expect(games.map((g) => g.id)).not.toContain('x-arknights')
    expect(games.map((g) => g.id)).not.toContain('x-revenue')
  })
  it('a page with few games has changed', () =>
    expect(() => parseCatalogue(page(link('a', 'A')))).toThrow('layout changed'))
})

describe('folder on Game8', () => {
  const list = (...folders: string[]): string =>
    page(folders.map((f) => `<a href="/games/${f}">x</a>`).join(''))
  it.each([
    ['Genshin Impact', 'genshin-impact', ['Genshin-Impact', 'Umamusume-Pretty-Derby'], 0],
    ['Umamusume', 'umamusume', ['Genshin-Impact', 'Umamusume-Pretty-Derby'], 1],
    ['The Seven Deadly Sins: Origin', 'seven-deadly-sins-origin', ['Seven-Deadly-Sins-Origin'], 0],
    ['Persona 5 X', 'persona-5-x', ['Persona-3-Reload', 'Persona-5-Phantom-X'], 1]
  ])('%s', (name, slug, folders, at) =>
    expect(findFolder(list(...folders), name, slug, [])).toBe(folders[at])
  )
  it('another game of the catalogue is not taken for it', () =>
    expect(
      findFolder(list('Honkai-Star-Rail'), 'Honkai Star', 'honkai-star', [
        { id: 'x-honkai-star-rail', name: 'Honkai: Star Rail' }
      ])
    ).toBeUndefined())
  it('none is chosen among several', () =>
    expect(findFolder(list('Bleach-Souls', 'Bleach-Heroes'), 'Bleach', 'bleach', [])).toBe(
      undefined
    ))
  it('part of a word is not the name', () =>
    expect(findFolder(list('Limbusville'), 'Limbus', 'limbus', [])).toBeUndefined())
})

describe('links of the first page of Game8', () => {
  it.each([
    'Character Tier List',
    'Best Hero Tier List',
    'Tier List',
    'Tier List and Best Characters'
  ])('%s is the tier list', (t) => expect(isTierLink(t)).toBe(true))
  it.each([
    'Weapon Tier List',
    'Reroll Tier List',
    'Tier List Maker',
    'Best Support Cards Tier List'
  ])('%s is not', (t) => expect(isTierLink(t)).toBe(false))
  it.each(['Builds', 'All Best Builds', 'All Character Builds', 'Best Builds'])(
    '%s has the builds',
    (t) => expect(isBuildsLink(t)).toBe(true)
  )
  it('the builds of a weapon or of one character are something else', () => {
    expect(isBuildsLink('Best Weapon Builds')).toBe(false)
    expect(isBuildsLink('Aino Builds')).toBe(false)
  })
  it.each(['Codes', 'Redeem Codes', 'All Redeem Codes', 'Umamusume Redeem Codes'])(
    '%s has the codes',
    (t) => expect(isCodesLink(t)).toBe(true)
  )
  it('a code of a stream is no list', () =>
    expect(isCodesLink('Livestream Redeem Codes')).toBe(false))
  it('the page most links lead to wins', () => {
    const links = [
      { text: 'a', url: '1' },
      { text: 'a', url: '2' },
      { text: 'a', url: '2' }
    ]
    expect(mostLinked(links, () => true)).toBe('2')
    expect(mostLinked(links, () => false)).toBeUndefined()
  })
  it('a page that says "Build" goes before one that only has the name', () =>
    expect(
      buildIndex(
        [
          { text: 'Aino', url: 'profile' },
          { text: 'Aino Best Build', url: 'build' },
          { text: 'Genshin - Danica Icon', url: 'danica' },
          { text: 'Some Sword Builds', url: 'sword' }
        ],
        chars
      )
    ).toEqual({ Aino: 'build', Danica: 'danica' }))
  it('farming articles by topic, without tier lists, teams or races', () =>
    expect(
      farmingEntries(
        [
          'How to Farm Primogems',
          'Dailies Guide',
          'Stamina Guide',
          'Best Farming Teams',
          'Taurus Cup Stamina and Stat Guidelines'
        ].map((text) => ({ text, url: text }))
      ).map(([t, topic]) => [t, topic])
    ).toEqual([
      ['How to Farm Primogems', 'premium'],
      ['Dailies Guide', 'routine'],
      ['Stamina Guide', 'resources']
    ]))
})

describe('tier list of gacha.gg', () => {
  const tier = (label: string, ...ids: string[]): string =>
    `<section><h3>${label}</h3><ul>${ids
      .map(
        (i) => `<li><a aria-label="${i}" href="/test-game/characters/${i.toLowerCase()}"></a></li>`
      )
      .join('')}</ul></section>`
  const html = page(
    `<main><header>Updated 22 December 2026</header>
     <div><h2>Tier list</h2></div><div>${tier('S', 'Aino')}${tier('A', 'Danica', 'Rover')}</div>
     <details><h3>S</h3><section><h3>S</h3><ul><li><a href="/test-game/characters/old">Old</a></li></ul></section></details>
     <div><h2>PvP</h2></div><div>${tier('S', 'Rover')}</div>
     <div><h2>What each character does</h2></div><div>${tier('S', 'Emilie')}</div></main>`
  )
  it('reads every list with the day of the update', () =>
    expect(parseGachaggTiers(html, URLG)).toEqual({
      source: 'gacha.gg',
      sourceUrl: URLG,
      sourceUpdated: '2026-12-22T00:00:00.000Z',
      modes: [
        {
          mode: 'Overall',
          tiers: ['S', 'A'],
          entries: [
            { characterId: 'aino', sourceName: 'Aino', tier: 'S' },
            { characterId: 'danica', sourceName: 'Danica', tier: 'A' },
            { characterId: 'rover', sourceName: 'Rover', tier: 'A' }
          ]
        },
        {
          mode: 'PvP',
          tiers: ['S'],
          entries: [{ characterId: 'rover', sourceName: 'Rover', tier: 'S' }]
        }
      ]
    }))
  it('a page without lists has changed', () =>
    expect(() => parseGachaggTiers(page('<main></main>'), URLG)).toThrow('layout changed'))
})

describe('tier list of Game8', () => {
  it.each([
    ['SS Rank Icon', 'SS'],
    ['Tier 1.5', 'T1.5'],
    ['Genshin - A+', 'A+'],
    ['S-Tier', 'S'],
    ['Explanation', null]
  ])('%s -> %s', (text, tier) => expect(tierOf(text)).toBe(tier))

  it('one list for each column, also for a role with few characters', () => {
    const html = article(`<h3>Character Tier List</h3><table>
      <tr><th>Tier</th><th>DPS</th><th>Buff</th></tr>
      <tr><th><img alt="SS Rank Icon"></th><td>${icons('Aino', 'Bennett')}</td><td>${icons('Danica')}</td></tr>
      <tr><th><img alt="S Rank Icon"></th><td>${icons('Chasca', 'Stranger')}</td><td>-</td></tr>
      <tr><th><img alt="A Rank Icon"></th><td>${icons('Emilie')}</td><td></td></tr></table>`)
    const { modes } = parseGame8Tiers(html, URL8, chars)
    expect(modes.map((m) => [m.mode, m.tiers, m.entries.length])).toEqual([
      ['DPS', ['SS', 'S', 'A'], 5],
      ['Buff', ['SS'], 1]
    ])
    // not in the roster yet: it stays, with the name of the source
    expect(modes[0].entries).toContainEqual({
      characterId: null,
      sourceName: 'Stranger',
      tier: 'S'
    })
  })
  it('an outfit in brackets is the character, with its whole name as a note', () => {
    const cut = `<a href="#"><img alt="Danica (Crane"><template>Danica (Crane's Ambition) <br>Rarity: SSR</template></a>`
    const html = article(`<h2>Tier List</h2><table>
      <tr><th>SS Tier</th><td>${icons('Aino', 'Bennett')}</td></tr>
      <tr><th>S Tier</th><td>${icons('Rover (Electro)')}${cut}</td></tr>
      <tr><th>A Tier</th><td>${icons('Emilie')}</td></tr></table>`)
    const { entries } = parseGame8Tiers(html, URL8, chars).modes[0]
    expect(entries[2]).toEqual({
      characterId: 'rover',
      sourceName: 'Rover (Electro)',
      tier: 'S',
      note: ['Rover (Electro)']
    })
    expect(entries[3].sourceName).toBe("Danica (Crane's Ambition)")
  })
  it('a list of weapons is no list of characters', () =>
    expect(() =>
      parseGame8Tiers(
        article(`<table><tr><th>SS Tier</th><td>${icons('Sword', 'Bow', 'Aino')}</td></tr>
          <tr><th>S Tier</th><td>${icons('Axe', 'Lance')}</td></tr>
          <tr><th>A Tier</th><td>${icons('Wand')}</td></tr></table>`),
        URL8,
        chars
      )
    ).toThrow('no tier list'))
  it('headings with a table of characters under each', () => {
    const row = (n: string): string => `<tr><td><a href="#">${n}</a></td><td>why</td></tr>`
    const html = article(`<h2>Best DPS Characters</h2><h3>SS Rank Main DPS Characters</h3>
      <table><tr><th>Character</th><th>Build</th></tr>${row('Aino')}${row('Bennett')}${row('Some Sword')}</table>
      <h3>A Rank Main DPS Characters</h3><table>${row('Chasca')}${row('Danica')}${row('Emilie')}</table>`)
    const { modes } = parseGame8Tiers(html, URL8, chars)
    expect(modes).toHaveLength(1)
    expect(modes[0].mode).toBe('Main DPS')
    expect(modes[0].entries.map((e) => `${e.tier} ${e.sourceName}`)).toEqual([
      'SS Aino',
      'SS Bennett',
      'A Chasca',
      'A Danica',
      'A Emilie'
    ])
  })
})

describe('build of gacha.gg', () => {
  const url = 'https://www.gacha.gg/test-game/characters/aino'
  const html = page(`<main><article>
    <div><h2>What Aino does</h2></div><div><p>She hits hard.</p></div>
    <div><h2>Best build for Aino</h2></div><div>
      <section><h3>Weapons</h3><ol><li><div><a href="#">Long Sword</a><span>Signature</span></div></li>
        <li><div><a href="#">Axe</a></div></li></ol></section>
      <section><h3>Gear sets</h3><ol><li><div><span title="Listed by 5 of 5 guides">Speed(4)Health(2)</span></div></li></ol></section>
      <section><h3>Cartridge</h3><ol><li><div><a href="#">Fireflies</a></div></li></ol></section>
      <section><h3>Main stats</h3><dl><div><dt>Cartridge</dt><dd>CRIT DMG&gt;ATK%/HP%</dd></div></dl></section>
    </div>
    <div><h2>Recommended by the game</h2></div><div>
      <section><h3>Teams</h3><ul><li><a href="/test-game/characters/aino">Aino</a><a href="/test-game/characters/rover">Rover</a></li></ul></section>
    </div></article></main>`)
  it('fields, sets, main stats and teams', () => {
    const b = parseGachaggBuild(html, chars[0], url)
    expect(b.source).toBe('gacha.gg')
    expect(b.summary).toBe('She hits hard.')
    expect(b.variants[0].fields).toEqual([
      { label: 'Weapons', values: ['Long Sword', 'Axe'] },
      { label: 'Gear sets', values: ['Speed (4) + Health (2)'] },
      { label: 'Cartridge', values: ['Fireflies'] },
      { label: 'Cartridge main stat', values: ['CRIT DMG > ATK% / HP%'] }
    ])
    expect(b.teams).toEqual([{ name: 'Team', members: ['Aino', 'Rover'] }])
  })
  it('a page without a build says so', () =>
    expect(() =>
      parseGachaggBuild(page('<main><h2>What Aino does</h2></main>'), chars[0], url)
    ).toThrow('no build for this character yet'))
})

describe('build of Game8', () => {
  const parse = (body: string): ReturnType<typeof parseGame8AnyBuild> =>
    parseGame8AnyBuild(article(body), chars[0], URL8, chars)
  it('rows of label and value, and teams', () => {
    const b = parse(`<h2>Aino Build Guide</h2><h3>DPS Build</h3><table>
      <tr><th>Best Weapon</th><td><a href="#">Everbright</a></td></tr>
      <tr><th>Overall Tier</th><td>SS</td></tr></table>
      <h2>Aino Best Teams</h2><h3>Aino Scorch Team</h3><table><tr><th>DPS</th><th>Support</th></tr>
      <tr><td><a href="#">Aino</a></td><td><a href="#">Rover</a></td></tr></table>`)
    expect(b.variants).toMatchObject([
      { name: 'DPS Build', fields: [{ label: 'Best Weapon', values: ['Everbright'] }] }
    ])
    expect(b.teams).toEqual([{ name: 'Scorch Team', members: ['Aino', 'Rover'] }])
  })
  it('rows of labels above rows of values', () =>
    expect(
      parse(`<h2>Aino Best Builds</h2><table>
        <tr><th>Best Weapon</th><th>Alternatives</th></tr>
        <tr><td><a href="#">Silverdawn</a></td><td><a href="#">Vista</a><a href="#">Harp</a></td></tr></table>`)
        .variants[0].fields
    ).toEqual([
      { label: 'Best Weapon', values: ['Silverdawn'] },
      { label: 'Alternatives', values: ['Vista', 'Harp'] }
    ]))
  it('lists of what is best, when there is no table of the build', () =>
    expect(
      parse(`<h2>Aino Best Build</h2><h3>Aino Best Artifacts</h3><table>
        <tr><th>Set</th><th>Set Bonus</th></tr>
        <tr><td><a href="#">Dragon Knight</a></td><td>More damage</td></tr>
        <tr><td><a href="#">Hard Leather</a></td><td>More crits</td></tr></table>`).variants[0]
        .fields
    ).toEqual([{ label: 'Artifacts', values: ['Dragon Knight', 'Hard Leather'] }]))
  it('a page about something else has no build', () =>
    expect(() =>
      parse(`<h2>Aino Stats</h2><table><tr><th>HP</th><td>100</td></tr></table>`)
    ).toThrow('no build for this character yet'))
})

describe('whole figures', () => {
  const art = (n: string): string => `https://www.gacha.gg/img/t/UI_AvatarIcon_${n}-card.webp`
  it('are found when every page has them', () => {
    const shape = shapeOf(['Ann', 'Bob', 'Cid'].map(art))!
    const html = (n: string): string =>
      `<img src="/img/t/UI_Gacha_AvatarImg_${n}.webp"><img src="/img/t/UI_AvatarIcon_${n}.webp">`
    const rule = findRule(
      shape,
      ['Ann', 'Bob'].map((n) => ({ art: art(n), html: html(n) }))
    )
    expect(wholeFigure(rule, art('Cid'))).toBe(
      'https://www.gacha.gg/img/t/UI_Gacha_AvatarImg_Cid.webp'
    )
    expect(
      findRule(shape, [
        { art: art('Ann'), html: html('Ann') },
        { art: art('Bob'), html: '' }
      ])
    ).toBe(null)
  })
})

describe('characters of another site', () => {
  const at = 'https://img.outerpedia.com/images/characters'
  const names = [
    "Holy Night's Blessing Dianne",
    'Dianne',
    ...Array.from({ length: 58 }, (_, i) => `N${i}`)
  ]
  const list = page(
    names
      .map(
        (n, i) =>
          `<span><a href="/characters/${n.toLowerCase().replace(/'/g, '').replace(/ /g, '-')}">
           <img src="${at}/portrait/CT_${2000 + i}.webp" alt="${n.split(' ').at(-1)}">
           <img src="https://img.outerpedia.com/images/ui/boss/CT_Class_Mage.webp" alt="">
           <img src="https://img.outerpedia.com/images/ui/boss/CT_Element_${i ? 'Fire' : 'Odd'}.webp" alt=""></a>
           <span title="${n}">${n}</span></span>`
      )
      .join('')
  )
  const entry = (name: string): Parameters<typeof toCharacters>[1][number] => ({
    slug: name.toLowerCase(),
    name,
    rarity: 0,
    icon: `https://www.gacha.gg/${name}-icon.webp`,
    art: `https://www.gacha.gg/${name}-icon.webp`
  })
  afterEach(() => {
    forgetPages()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })
  const answer = (status: number): void => {
    forgetPages()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(status === 200 ? list : '', { status }))
    )
  }

  it('give their whole figure to those of gacha.gg, whose face stays the icon', () => {
    const all = ['Holy Night’s Blessing Dianne', 'N0', 'N1', 'N2', 'Somebody New'].map(entry)
    // element and class of gacha.gg may be swapped or missing
    all[1] = { ...all[1], element: 'Healer', role: 'Fire' }
    all[4] = { ...all[4], element: 'Water', role: 'Healer' }
    const chars = toCharacters('x-outerplane', all, null, parseOuterpedia(list))
    const of = (name: string): Character | undefined => chars.find((c) => c.name === name)
    expect(of('Holy Night’s Blessing Dianne')).toMatchObject({
      icon: all[0].icon,
      art: `${at}/full/IMG_2000.webp`,
      portrait: `${at}/full/IMG_2000.webp`
    })
    // the two have the same name under their picture
    expect(of('Dianne')?.art).toBe(`${at}/full/IMG_2001.webp`)
    expect(of('N0')).toMatchObject({ element: 'Fire', path: 'Mage' })
    // one that is only on gacha.gg stays as it is
    expect(of('Somebody New')).toMatchObject({
      art: all[4].art,
      portrait: all[4].art,
      element: 'Water',
      path: 'Healer'
    })
  })
  it('are added when gacha.gg does not have them, each once and by name', () => {
    const all = ['Holy Night’s Blessing Dianne', 'N0', 'N1', 'N2', 'Somebody New'].map(entry)
    const chars = toCharacters('x-outerplane', all, null, parseOuterpedia(list))
    expect(chars).toHaveLength(61)
    expect(new Set(chars.map((c) => c.id)).size).toBe(61)
    expect(chars.map((c) => c.name)).toEqual(
      chars.map((c) => c.name).sort((a, b) => a.localeCompare(b))
    )
    expect(chars.find((c) => c.name === 'Dianne')).toEqual({
      id: 'dianne',
      game: 'x-outerplane',
      name: 'Dianne',
      rarity: 0,
      element: 'Fire',
      path: 'Mage',
      icon: `${at}/faceicon/FI_2001.png`,
      art: `${at}/full/IMG_2001.webp`,
      portrait: `${at}/full/IMG_2001.webp`
    })
  })
  it('a page with almost nobody is refused', () =>
    expect(() => parseOuterpedia(page(''))).toThrow('format changed'))
  it('stay those saved when the site does not answer', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    answer(404)
    const saved: Character[] = [
      { ...chars[0], art: `${at}/full/IMG_1.webp` },
      { ...chars[1], art: 'https://www.gacha.gg/b-icon.webp' }
    ]
    expect([...(await extrasOf('x-outerplane', async () => saved))]).toEqual([['aino', saved[0]]])
  })
  it('are not looked for in the other games', async () => {
    answer(200)
    expect((await extrasOf('x-test-game')).size).toBe(0)
    expect(fetch).not.toHaveBeenCalled()
  })
})

it('codes beside the day they were added', () => {
  const box = (code: string): string =>
    `<div class="a-clipboard__container"><input value="${code}"><button></button><div>Copied</div></div>`
  const { active } = parseGame8Codes(
    `<html><body><div class="archive-style-wrapper"><h2>All Redeem Codes</h2><table>
     <tr><th>Date Added</th><th>Code &amp; Reward</th></tr>
     <tr><td>09/24/2026</td><td>${box('WEBSTORE1YEAR')}<hr>100 Stamps</td></tr></table></div></body></html>`
  )
  expect(active).toEqual([{ code: 'WEBSTORE1YEAR', rewards: '100 Stamps' }])
})

it('codes in a list instead of a table', () => {
  const li = (code: string, rewards: string): string => `<li><b>${code}</b> - ${rewards}</li>`
  const report = parseGame8Codes(
    `<html><body><div class="archive-style-wrapper"><h2>Origin Codes</h2><h3>Livestream Codes</h3>
     <ul>${li('NEWYEAR2027', 'Gold x1,000')}${li('Tip', 'use it soon')}</ul><h2>How to Redeem</h2>
     <ul>${li('SETTINGS', 'open them')}</ul><h2>Expired Origin Codes</h2><h3>All Codes</h3>
     <ul>${li('KEEPFAITH', 'Gold x5')}</ul></div></body></html>`
  )
  expect(report.active).toEqual([{ code: 'NEWYEAR2027', rewards: 'Gold x1,000' }])
  expect(report.expired).toEqual(['KEEPFAITH'])
})

it('a build whose pieces are named by their pictures', () => {
  const line = (alt: string, name: string): string =>
    `<div><img alt="${alt} Icon">： <a href="/games/X/archives/1">${name}</a></div>`
  const hero = { id: 'a', game: 'x-t' as const, name: 'Aino', rarity: 5, icon: '', art: '' }
  const build = parseGame8AnyBuild(
    `<html><body><div class="archive-style-wrapper"><h2>Aino Best Builds</h2><h3>General Use Aino</h3>
     <table><tr><th colspan="2">HOT</th></tr><tr><td>${line('Weapon Skill', 'Blue Axe')}<div><img alt="Emblem Icon">： -</div></td>
     <td>${line('Passive Skill A', 'Prime 4')}</td></tr></table></div></body></html>`,
    hero,
    'https://game8.co/games/X/archives/2',
    [hero]
  )
  expect(build.variants[0].fields).toEqual([
    { label: 'Weapon Skill', values: ['Blue Axe'] },
    { label: 'Passive Skill A', values: ['Prime 4'] }
  ])
})

it('a build told by skills side by side, stars and one item', () => {
  const hero = { id: 'a', game: 'x-t' as const, name: 'Aino', rarity: 0, icon: '', art: '' }
  const star = (name: string, n: number): string =>
    `<tr><th>${name}</th><td>${'★'.repeat(n)}</td></tr>`
  const build = parseGame8AnyBuild(
    `<html><body><div class="archive-style-wrapper"><h2>Aino Best Build</h2><h3>Best Skills</h3>
     <table><tr><td><a href="/games/X/archives/1">Draw</a></td><td><a href="/games/X/archives/2">Wave</a></td></tr></table>
     <h3>Best Stat Priority</h3><table>${star('HP', 5)}${star('Attack', 3)}${star('Break', 5)}</table>
     <h3>Best Held Item</h3><table><tr><td>Amulet</td><th>Main Stat</th><td>HP</td></tr><tr><th>Effects</th></tr></table>
     <table><tr><th>Draw 【BOOSTED】</th><td>It gives more</td></tr></table></div></body></html>`,
    hero,
    'https://game8.co/games/X/archives/3',
    [hero]
  )
  expect(build.variants).toHaveLength(1)
  expect(build.variants[0].fields).toEqual([
    { label: 'Skills', values: ['Draw', 'Wave'] },
    { label: 'Stat priority', values: ['HP = Break > Attack'] },
    { label: 'Held Item', values: ['Amulet'] }
  ])
})

it('a numbered order is one field, and names under one title are another', () => {
  const hero = { id: 'a', game: 'x-t' as const, name: 'Aino', rarity: 0, icon: '', art: '' }
  const { variants } = parseGame8AnyBuild(
    `<html><body><div class="archive-style-wrapper"><h2>Aino Build</h2><h3>Skill Priority</h3>
     <table><tr><th>Priority</th><th>Skill</th></tr><tr><th>1</th><td>Legs</td></tr><tr><th>2</th><td>Tactics</td></tr></table>
     <h3>Card Sets</h3><table><tr><th colspan="2">Recommended Cards</th></tr><tr><td>Creation</td><td>Truth</td></tr></table>
     </div></body></html>`,
    hero,
    'https://game8.co/games/X/archives/4',
    [hero]
  )
  expect(variants.flatMap((v) => v.fields)).toEqual([
    { label: 'Skill Priority', values: ['Legs > Tactics'] },
    { label: 'Recommended Cards', values: ['Creation', 'Truth'] }
  ])
})

it('samples are the items themselves, also when they are lists', () => {
  expect(
    samplesOf([
      ['a', 1],
      ['b', 2]
    ])
  ).toEqual([
    ['a', 1],
    ['b', 2]
  ])
  expect(samplesOf([])).toEqual([])
  expect(samplesOf([1, 2, 3, 4, 5])).toEqual([1, 3, 5])
})

it('words of gacha.gg that only its styles keep apart', () =>
  expect(
    spaced('<ol><li class="a"><span>1</span><p>Play it</p></li></ol><b>Name</b><i>S</i>')
  ).toBe('<ol> <li class="a"> <span> </span> <p>Play it</p> </li> </ol> <b>Name</b> <i>S</i>'))

describe('codes of Game8 in other tables', () => {
  it('one column with the code above its rewards', () => {
    const html = article(`<h2>Active Codes</h2><table><tr><th>All Active Code(s)</th></tr>
      <tr><td><div class="a-clipboard__container"><input value="GIFT2026"></div><hr><div>Gold x50</div></td></tr></table>
      <h2>Past Codes</h2><table><tr><th>Expired Codes and Past Rewards</th></tr>
      <tr><td><b>OLDCODE</b><hr><div>Gold x1</div></td></tr></table>`)
    expect(parseGame8Codes(html)).toMatchObject({
      active: [{ code: 'GIFT2026', rewards: 'Gold x50' }],
      expired: ['OLDCODE']
    })
  })
  it('the code is a link', () =>
    expect(
      parseGame8Codes(
        article(`<h3>Active Codes</h3><table><tr><th>Redeem Codes</th><th>Rewards</th></tr>
        <tr><td><a href="https://x.test">DEV_10_N0TE</a></td><td>Gold</td></tr></table>`)
      ).active
    ).toEqual([{ code: 'DEV_10_N0TE', rewards: 'Gold' }]))
})

describe('sources of an added game', () => {
  beforeEach(forgetPages)
  afterEach(() => {
    vi.unstubAllGlobals()
    forgetPages()
  })
  it('a site that does not cover the game answers "not found", not an error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        String(url) === 'https://game8.co/games'
          ? new Response(page('<a href="/games/Another-Game">x</a>'))
          : new Response('', { status: 404 })
      )
    )
    const providers = addedProviders({ id: 'x-test-game', name: 'Test Game' })
    expect(new Set(providers.map((p) => p.id)).size).toBe(8)
    for (const p of providers)
      await expect(p.fetch(), p.id).rejects.toMatchObject({ name: 'HttpError', status: 404 })
  })
})
