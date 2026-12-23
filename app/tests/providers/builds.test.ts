import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { writeCache } from '../../src/main/cache'
import { HttpError } from '../../src/main/http'
import { createHandlers } from '../../src/main/ipc'
import { parseBuild } from '../../src/main/providers/builds'
import { parseDotggIndex } from '../../src/main/providers/builds/dotgg'
import {
  parseLinkIndex,
  parseSpIndex,
  parseZzzIndex
} from '../../src/main/providers/builds/indexes'
import { parseRhodesIndex } from '../../src/main/providers/builds/rhodes'
import { buildPage } from '../../src/shared/builds'
import { GAME_DATA } from '../../src/shared/game-data'
import { BuildSchema } from '../../src/shared/schemas'
import { BUILD_SOURCES } from '../../src/shared/sources'
import type { Build, Character, GameId } from '../../src/shared/types'

const fx = (f: string): string => readFileSync(join(__dirname, '../../fixtures', f), 'utf8')
const char = (game: GameId, name: string, id = name.toLowerCase()): Character => ({
  id,
  game,
  name,
  rarity: 5,
  icon: '',
  art: ''
})
const none = async (): Promise<string> => Promise.reject(new Error('no other page'))
const read = async (game: GameId, name: string, file: string, get = none): Promise<Build> => {
  const build = await parseBuild(fx(file), char(game, name), 'https://x.test/1', get)
  return BuildSchema.parse(build)
}
/** { label: values } of a variant */
const said = (b: Build, i = 0): Record<string, string[]> =>
  Object.fromEntries((b.variants[i].fields ?? []).map((f) => [f.label, f.values]))
const shared = (b: Build): Record<string, string[]> =>
  Object.fromEntries((b.fields ?? []).map((f) => [f.label, f.values]))

describe('Zenless Zone Zero', () => {
  it('build, skills and teams without the Bangboo', async () => {
    const b = await read('zzz', 'Trigger', 'zzz/game8-build-trigger.html')
    expect(b.variants.map((v) => v.name)).toEqual(['Stun'])
    expect(said(b)).toEqual({
      'W-Engine': ['Spectral Gaze'],
      Alternatives: [
        'The Restrained',
        'Ice-Jade Teapot',
        'Hellfire Gears',
        'Six Shooter',
        'Precious Fossilized Core'
      ],
      'Drive Discs': ['Shadow Harmony (4-pc)', 'Woodpecker Electro (2-pc)'],
      'Disc 6': ['Impact'],
      'Disc 5': ['Electric DMG'],
      'Disc 4': ['CRIT Rate'],
      Substats: ['CRIT Rate, CRIT DMG, ATK']
    })
    expect(shared(b)).toEqual({
      'Skill priority': [
        'Core Skill = Basic Attack = Special Attack > Chain Attack > Assist > Dodge'
      ]
    })
    expect(b.teams).toHaveLength(4)
    expect(b.teams[1]).toEqual({
      name: 'Trigger Aftershock Team',
      members: ['Trigger', 'Astra', 'Soldier 0 Anby']
    })
    expect(b.summary).toMatch(/^This Trigger build focuses on stunning/)
    expect(b.sourceUpdated).toBe('2026-12-18T03:14:53.000Z')
  })
  it('the newer layout of the page', async () => {
    const b = await read('zzz', 'Phoenix', 'zzz/game8-build-phoenix.html')
    expect(said(b)).toEqual({
      'W-Engine': ['Plume of Rebirth'],
      Alternatives: ['Angel in the Shell', 'Frostfall Sickle', 'Fusion Compiler', 'Weeping Gemini'],
      'Drive Discs': ['Freedom Blues (4-pc)', "Phaethon's Melody (2-pc)"],
      'Disc 4': ['Anomaly Proficiency'],
      'Disc 5': ['Fire DMG, PEN Ratio, or ATK%'],
      'Disc 6': ['Anomaly Mastery'],
      Substats: ['Anomaly Proficiency, ATK%, PEN']
    })
    expect(shared(b)['Skill priority'][0]).toMatch(/^Core Skill > Basic Attack > /)
    expect(b.teams[0].members).toEqual(['Phoenix', 'Velina', 'Remielle'])
  })
  it('a character not released yet has no build; a table that changed is another matter', async () => {
    const hugie = read('zzz', 'Hugie', 'zzz/game8-build-hugie.html')
    await expect(hugie).rejects.toMatchObject({ name: 'NoBuildError' })
    const changed = fx('zzz/game8-build-trigger.html').replaceAll('Best W-Engine', 'Weapon')
    await expect(parseBuild(changed, char('zzz', 'Trigger'), 'u', none)).rejects.toThrow(/layout/)
  })
})

describe('Endfield', () => {
  const teamsPage = fx('ef/game8-teams-gilberta.html')
  it('builds with their gear set, and the teams of the page it links', async () => {
    const get = vi.fn(async () => teamsPage)
    const b = await read('ef', 'Gilberta', 'ef/game8-build-gilberta.html', get)
    expect(get.mock.calls).toEqual([['https://game8.co/games/Arknights-Endfield/archives/577243']])
    expect(b.variants.map((v) => v.name)).toEqual(['Endgame Support', 'Early Game Support'])
    expect(said(b)).toEqual({
      Weapon: ['Delivery Guaranteed'],
      'Essence priority': ['Pursuit', 'Ultimate Gain Boost', 'Will Boost'],
      Gear: [
        'Eternal Xiranite Light Armor',
        'Eternal Xiranite Wraps',
        'Eternal Xiranite Auxiliary Arm',
        'Redeemer Seal'
      ],
      'Gear set': ['Eternal Xiranite']
    })
    expect(shared(b)).toEqual({
      'Skill priority': ['Ultimate', 'Battle Skill', 'Combo Skill'],
      'Talent priority': ["Messenger's Song", 'Late Reply']
    })
    expect(b.teams.slice(0, 3)).toEqual([
      { name: 'Gilberta Cryo-Nature Team 1', members: ['Gilberta', 'Yvonne', 'Alesh', 'Xaihi'] },
      { name: 'Gilberta Cryo-Nature Team 2', members: ['Gilberta', 'Yvonne', 'Kay', 'Arcane'] },
      {
        name: 'Gilberta Electric-Nature Team',
        members: ['Gilberta', 'Avywenna', 'Arclight', 'Perlica']
      }
    ])
  })
  it('the pages of the other operators in the menu are not its teams', async () => {
    const page = fx('ef/game8-build-gilberta.html').replaceAll(
      'Gilberta Best Team Comps',
      'Akekuri Team Comps'
    )
    const get = vi.fn(async () => teamsPage)
    const b = await parseBuild(page, char('ef', 'Gilberta'), 'u', get)
    expect(get).not.toHaveBeenCalled()
    expect(b.teams).toEqual([])
  })
  it('teams on its own page come before another page, and only those it is in', async () => {
    const team = (...names: string[]): string =>
      `<tr>${names.map((n) => `<td><a href="#">${n}</a></td>`).join('')}</tr>`
    const own = `<h2>Gilberta Best Teams</h2><h3>Freeze</h3><table><tr><th>Team</th></tr>${team('Gilberta', 'Yvonne')}${team('Kay', 'Yvonne')}</table>`
    const page = fx('ef/game8-build-gilberta.html').replace('</body>', `${own}</body>`)
    const get = vi.fn(async () => teamsPage)
    const b = await parseBuild(page, char('ef', 'Gilberta'), 'u', get)
    expect(get).not.toHaveBeenCalled()
    expect(b.teams).toEqual([{ name: 'Freeze 1', members: ['Gilberta', 'Yvonne'] }])
  })
  it('without the page of the teams the build is shown with the saved teams', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const page = fx('ef/game8-build-gilberta.html')
    const saved = { teams: [{ name: 'Old', members: ['Gilberta'] }] } as Build
    const b = await parseBuild(page, char('ef', 'Gilberta'), 'u', none, saved)
    expect(b.variants).toHaveLength(2)
    expect(b.teams).toEqual(saved.teams)
    vi.restoreAllMocks()
  })
  it('builds in tabs; the same kit worn twice stays twice', async () => {
    const b = await read('ef', 'Arcane', 'ef/game8-build-arcane.html', async () => teamsPage)
    expect(b.variants.map((v) => v.name)).toEqual([
      'INT Form DPS: Corrosion DPS',
      'INT Form DPS: Skill DPS',
      'WILL Form Support'
    ])
    for (let i = 0; i < 3; i++) expect(said(b, i).Gear).toHaveLength(4)
  })
})

describe('a page that lost a part is refused, never read as half a build', () => {
  it.each([
    ['zzz', 'Trigger', 'zzz/game8-build-trigger.html', 'Drive Disc', 'Discs'],
    ['zzz', 'Trigger', 'zzz/game8-build-trigger.html', 'Best Build', 'Setup'],
    ['ef', 'Gilberta', 'ef/game8-build-gilberta.html', 'Best Gear', 'Kit'],
    ['sp', 'Cinderella', 'sp/game8-build-cinderella.html', 'Epiphany', 'Card'],
    ['czn', 'Ethea', 'czn/game8-build-ethea.html', 'Cards', 'Deck']
  ] as const)('%s %s without "%s"', async (game, name, file, from, to) => {
    const page = fx(file).replaceAll(from, to)
    const result = parseBuild(page, char(game, name), 'u', none)
    await expect(result).rejects.toThrow(/layout/)
    await expect(result).rejects.not.toMatchObject({ name: 'NoBuildError' })
  })
  it('Chaos Zero Nightmare: the sets are found by what they are, also without their title', async () => {
    const page = fx('czn/game8-build-ethea.html').replaceAll('Memory Fragments', 'Something')
    const b = await parseBuild(page, char('czn', 'Ethea'), 'u', none)
    expect(said(b)['Memory Fragments']).toEqual(['Research and Proof Set', "Tetra's Authority Set"])
    expect(said(b)['Stat priority'][0]).toBe('Defense')
  })
})

it('Silver Palace: one variant per build, motives and teams', async () => {
  const b = await read('sp', 'Cinderella', 'sp/game8-build-cinderella.html')
  expect(b.variants.map((v) => v.name)).toEqual(['Best', 'Crit DMG', 'Skill DMG'])
  expect(said(b, 2)).toEqual({
    Epiphany: ['Until Death Do Us Part'],
    'Implement Set': ["Queen's Divine Right"]
  })
  expect(shared(b).Motives).toEqual([
    'The Burning Stone Mystery (★5)',
    'The Little Red Riding Hood Mystery (★5)',
    'The Undying Flesh Mystery (★4)',
    'The Furious Speed Mystery (★3)'
  ])
  expect(b.teams).toEqual([
    {
      name: 'Cinderella Best DPS Team',
      members: ['Cinderella', 'Tinsley', 'Cynthia II', 'Gratia']
    },
    { name: 'Ignis DPS Team', members: ['Cinderella', 'Cordelia', 'Cynthia II', 'Firtho'] }
  ])
})

it('Chaos Zero Nightmare: a variant per tab, its cards, and teams with the character itself', async () => {
  const b = await read('czn', 'Ethea', 'czn/game8-build-ethea.html')
  expect(b.variants.map((v) => v.name)).toEqual(['Void Support/Kayron', 'Basic Attack/Chizuru'])
  expect(said(b)).toMatchObject({
    Partner: ['Tonya'],
    'Memory Fragments': ['Research and Proof Set', "Tetra's Authority Set"],
    'Stat priority': ['Defense', 'Defense %', 'Health', 'Ego Recovery']
  })
  expect(said(b).Cards).toContain('Charging Time 1 ×3')
  expect(b.teams).toEqual([
    { name: 'Best team', members: ['Ethea', 'Kayron', 'Orlea'] },
    { name: 'Best team 2', members: ['Ethea', 'Chizuru', 'Rei'] }
  ])
  expect(b.summary).not.toMatch(/Hover over/)
})

describe('Arknights', () => {
  it('skill to train, how far, and what the module is for', async () => {
    const b = await read('ak', 'Aphrissa', 'ak/rhodes-build-aphrissa.html')
    expect(said(b)).toMatchObject({
      'Train first': ['S3: The Essence of Chaos'],
      'How far': ['Aim for Mastery 3'],
      'Train next': ['S2: Prompt Criticality'],
      'Works well with': ['Cuora', 'Suzuran', 'Ptilopsis']
    })
    expect(said(b).Modules[0]).toMatch(/^BLA-Y: The first level saves eight DP/)
    expect(b.teams).toEqual([])
    expect(b.sourceUpdated).toBe('2026-12-17T00:00:00.000Z')
  })
  it('an operator without skills has no build', async () => {
    const castle = read('ak', 'Castle-3', 'ak/rhodes-build-castle-3.html')
    await expect(castle).rejects.toMatchObject({ name: 'NoBuildError' })
  })
})

it('Brown Dust 2: equipment by the names of its pictures; what has no name is counted, not guessed', async () => {
  const b = await read('bd2', 'Darian', 'bd2/dotgg-build-darian.html')
  expect(b.variants.map((v) => v.name)).toEqual(['PvE'])
  expect(said(b)).toEqual({
    Equipment: [
      'Revelatio',
      'Invulnerable Armor + Helm of Carnage or Fiend Guard + Radiant Wisdom',
      '2 more shown only as pictures there'
    ],
    Substats: ['5 ATK% substats + 10 CDMG substats']
  })
  expect(shared(b)).toEqual({
    'Exclusive gear': ['Revelatio (exclusive 45 ATK%, main stats ATK + CDMG)'],
    'Bond potential': [
      'Prophetic Dream: ATK 52%, MRES 13.4%',
      'Bittersweet Bunny: ATK 80, Crit DMG 28.4%, Water DMG 30%'
    ]
  })
  // older than 30 days: the page of the character says "Possibly outdated"
  expect(b.sourceUpdated).toBe('2026-01-02T04:12:58.000Z')
})

it('Brown Dust 2: the substats end with their line', async () => {
  const page = fx('bd2/dotgg-build-darian.html').replace(
    /10 CDMG substats/,
    '10 CDMG substats<br>Bond Potentials — Prophetic Dream'
  )
  const b = await parseBuild(page, char('bd2', 'Darian'), 'u', none)
  expect(said(b).Substats).toEqual(['5 ATK% substats + 10 CDMG substats'])
})

describe('lists of the pages', () => {
  it('only addresses of the source', () => {
    const row = (href: string): string => `<a href="${href}">A Build</a>`
    for (const href of [
      'https://evil.test/archives/1',
      '//evil.test/archives/1',
      'http://game8.co/archives/1',
      'https://game8.co.evil.test/archives/1',
      'https://game8.co/tier'
    ])
      expect(parseLinkIndex(row(href), /^(.+?) Build$/)).toEqual({})
    expect(parseLinkIndex(row('https://game8.co/games/X/archives/1'), /^(.+?) Build$/)).toEqual({
      A: 'https://game8.co/games/X/archives/1'
    })
  })
  it('Zenless Zone Zero: released and upcoming characters of the menu', () => {
    const index = parseZzzIndex(fx('zzz/game8-build-index.html'))
    expect(Object.keys(index)).toHaveLength(66)
    expect(index.Anby).toBe('https://game8.co/games/Zenless-Zone-Zero/archives/436705')
    expect(Object.keys(index).filter((n) => /^All|Characters/.test(n))).toEqual([])
  })
  it('Silver Palace: the table of the builds only', () => {
    const index = parseSpIndex(fx('sp/game8-build-index.html'))
    expect(Object.keys(index)).toHaveLength(19)
    expect(index['Cynthia II']).toMatch(/\/648546$/)
  })
  it('links by their text, sitemap and guides', () => {
    const a = (text: string, n: number): string => `<a href="/games/X/archives/${n}">${text}</a>`
    expect(
      parseLinkIndex(
        a('Si Best Builds', 1) +
          a('All Character Builds', 2) +
          a('Tier List', 3) +
          a('Si Build', 4),
        /^(.+?) (?:Best )?Builds?(?: and Teams)?$/
      )
    ).toEqual({ Si: 'https://game8.co/games/X/archives/1' })
    expect(
      parseRhodesIndex(
        '<loc>https://arknightsguide.com/tools</loc><loc>https://arknightsguide.com/operators/chen</loc>'
      )
    ).toEqual({ chen: 'https://arknightsguide.com/operators/chen' })
    expect(
      parseDotggIndex(
        '<a href="https://dotgg.gg/brown-dust-2/character-guide-sacred-justia/">x</a><a href="https://evil.test/character-guide-a/">y</a>'
      )
    ).toEqual({
      'sacred-justia': 'https://dotgg.gg/brown-dust-2/character-guide-sacred-justia/'
    })
  })
  it('a character gets the page with its exact name before one that only stands for it', () => {
    const chars = [char('ak', 'Amiya'), char('ak', 'Chen')]
    const index = { 'amiya-guard': 'g', amiya: 'a', someone: 's' }
    const { aliases } = GAME_DATA.ak
    expect(buildPage(index, chars[0], chars, aliases)).toBe('a')
    expect(buildPage({ 'amiya-guard': 'g' }, chars[0], chars, aliases)).toBe('g')
    expect(buildPage(index, chars[1], chars, aliases)).toBeUndefined()
  })
})

describe('getBuild for the other games', () => {
  let dir: string
  const PAGE = 'https://game8.co/games/Zenless-Zone-Zero/archives/495167'
  const make = async (
    fetchText: (url: string) => Promise<string>
  ): Promise<ReturnType<typeof createHandlers>> => {
    const save = (providerId: string, data: unknown): Promise<void> =>
      writeCache(join(dir, 'data'), {
        providerId,
        sourceUrl: 'https://x.test',
        fetchedAt: '2026-12-23T00:00:00.000Z',
        data
      })
    // the same id in two games: nothing of one may show up in the other
    await save('zzz.characters', [char('zzz', 'Trigger', '1361')])
    await save('ak.characters', [char('ak', 'Aphrissa', '1361')])
    await save(BUILD_SOURCES.zzz.index, { Trigger: PAGE })
    await save(BUILD_SOURCES.ak.index, {
      aphrissa: 'https://arknightsguide.com/operators/aphrissa'
    })
    return createHandlers(
      { userData: dir, getWindow: () => null, providers: [], fetchText },
      async () => {}
    )
  }
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'gh-builds-'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => {
    vi.restoreAllMocks()
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 })
  })

  it('reads the source of the game and keeps the builds of two games apart', async () => {
    const h = await make(async (url) =>
      fx(url === PAGE ? 'zzz/game8-build-trigger.html' : 'ak/rhodes-build-aphrissa.html')
    )
    const [z, a] = await Promise.all([h.getBuild('zzz', '1361'), h.getBuild('ak', '1361')])
    expect(z.state).toMatchObject({ state: 'fresh', label: 'Game8' })
    expect(a.state).toMatchObject({ state: 'fresh', label: 'Rhodes Field Guide' })
    expect(said(z.data!)['W-Engine']).toEqual(['Spectral Gaze'])
    expect(said(a.data!)['Train first']).toEqual(['S3: The Essence of Chaos'])
    // at the next start from the copy on disk, with all its fields
    const later = await make(async (url) => Promise.reject(new HttpError('HTTP 503', url, 503)))
    const again = await later.getBuild('zzz', '1361')
    expect(again.state.state).toBe('saved')
    expect(again.data).toEqual(z.data)
  })
  it('a page without a build is told apart from a source that cannot be reached', async () => {
    const h = await make(async (url) => {
      if (url === PAGE) return fx('zzz/game8-build-hugie.html')
      throw new HttpError('HTTP 503', url, 503)
    })
    expect((await h.getBuild('zzz', '1361')).state.errorCode).toBe('not-found')
    expect((await h.getBuild('ak', '1361')).state.errorCode).toBe('unreachable')
  })
  it('a saved address outside the source is never asked', async () => {
    const get = vi.fn(async () => fx('zzz/game8-build-trigger.html'))
    const h = await make(get)
    await writeCache(join(dir, 'data'), {
      providerId: BUILD_SOURCES.zzz.index,
      sourceUrl: 'x',
      fetchedAt: '2026-12-23T00:00:00.000Z',
      data: { Trigger: 'https://evil.test/archives/1' }
    })
    expect((await h.getBuild('zzz', '1361')).state.state).toBe('error')
    expect(get).not.toHaveBeenCalled()
  })
  it('a page that lost skills and teams leaves the saved build, for 30 days', async () => {
    const page = fx('zzz/game8-build-trigger.html')
    const less = page.replaceAll('Skill Priority', 'Upgrades').replaceAll('Best Team', 'Group')
    const saved = await parseBuild(page, char('zzz', 'Trigger', '1361'), PAGE, none)
    const save = (days: number): Promise<void> =>
      writeCache(join(dir, 'data'), {
        providerId: 'zzz.build.1361',
        sourceUrl: PAGE,
        fetchedAt: new Date(Date.now() - days * 86400000).toISOString(),
        data: saved
      })
    let h = await make(async () => less)
    await save(3)
    const kept = await h.getBuild('zzz', '1361')
    expect(kept.state).toMatchObject({ state: 'saved', errorCode: 'layout' })
    expect(kept.data?.teams).toHaveLength(4)
    h = await make(async () => less)
    await save(40)
    const believed = await h.getBuild('zzz', '1361')
    expect(believed.state.state).toBe('fresh')
    expect(believed.data?.teams).toEqual([])
  })
  it('a page of teams that does not answer is asked again at the next opening', async () => {
    const BUILD = 'https://game8.co/games/Arknights-Endfield/archives/1'
    let up = false
    const h = await make(async (url) => {
      if (url === BUILD) return fx('ef/game8-build-gilberta.html')
      if (!up) throw new HttpError('HTTP 503', url, 503)
      return fx('ef/game8-teams-gilberta.html')
    })
    for (const [providerId, data] of [
      ['ef.characters', [char('ef', 'Gilberta', 'g')]],
      [BUILD_SOURCES.ef.index, { Gilberta: BUILD }]
    ] as const)
      await writeCache(join(dir, 'data'), {
        providerId,
        sourceUrl: 'x',
        fetchedAt: '2026-12-23T00:00:00.000Z',
        data
      })
    const first = await h.getBuild('ef', 'g')
    expect([first.state.state, first.data?.teams]).toEqual(['fresh', []])
    up = true
    expect((await h.getBuild('ef', 'g')).data?.teams.length).toBeGreaterThan(5)
  })
  it('a game that does not exist', async () => {
    const h = await make(none)
    for (const game of ['nope', 'constructor'])
      expect((await h.getBuild(game as GameId, '1')).state.state).toBe('error')
  })
})
