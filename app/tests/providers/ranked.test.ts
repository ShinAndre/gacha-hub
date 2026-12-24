import { afterEach, expect, it, vi } from 'vitest'
import { addedProviders, countBuilds, previewGame } from '../../src/main/providers/added'
import { forgetPages } from '../../src/main/providers/added/pages'
import {
  parseGame8Ranking,
  parsePocketGamerRanking,
  rankingLinks,
  withIdsOf
} from '../../src/main/providers/added/ranked'
import { characterImageUrls } from '../../src/main/images'
import { setAddedGames } from '../../src/shared/added-games'
import { toImgUrl } from '../../src/shared/imgUrl'
import { KNOWN_SOURCES } from '../../src/shared/sources'
import type { AddedGameId, Character } from '../../src/shared/types'

const page = (body: string): string =>
  `<!DOCTYPE html><html><head></head><body>${body}</body></html>`
const serve = (pages: Record<string, string>): void => {
  forgetPages()
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      pages[String(url)] ? new Response(pages[String(url)]) : new Response('', { status: 404 })
    )
  )
}
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  setAddedGames([])
})

const tier = (n: number, name: string, body: string): string =>
  `<h2 class="indent"><div><span>${n}</span></div> ${name} Tier </h2><div class="list-body">${body}</div>`
const li = (...names: string[]): string => names.map((n) => `<li>${n}</li>`).join('')
const POCKET = 'https://www.pocketgamer.com/dissidia-duellum-final-fantasy/tier-list/'

it('Pocket Gamer: names in a list, without the words after them', () => {
  const list = parsePocketGamerRanking(
    page(
      tier(1, 'S', li('[Iron Striker] Izuku: Naturally, the hero.', 'All Might') + '<p>Words</p>') +
        tier(2, 'A', li('[Caution: High Voltage] Denki', 'Stain', 'Stain')) +
        tier(3, 'B', li('Dabi')) +
        '<h2>4 Reroll guide</h2><div class="list-body"><li>Not one</li></div>'
    ),
    POCKET
  )
  expect(list.modes[0].entries.map((e) => [e.tier, e.sourceName])).toEqual([
    ['S', '[Iron Striker] Izuku'],
    ['S', 'All Might'],
    ['A', '[Caution: High Voltage] Denki'],
    ['A', 'Stain'],
    ['B', 'Dabi']
  ])
})
it('Pocket Gamer: names in bold above the words, and a tier without names is a change', () => {
  const bold = (n: string): string => `<strong>${n}</strong><p>He is good.</p>`
  const html =
    tier(1, 'S', bold('Cloud') + bold('Gaia')) + tier(2, 'A', bold('Y’shtola') + bold('Iroha'))
  const list = parsePocketGamerRanking(page(html + tier(3, 'B', bold('Kuja'))), POCKET)
  expect(list.modes[0].entries).toHaveLength(5)
  expect(list.modes[0].entries[2]).toEqual({
    characterId: 'yshtola',
    sourceName: 'Y’shtola',
    tier: 'A'
  })
  expect(() => parsePocketGamerRanking(page(html + tier(3, 'B', '<p>x</p>')), POCKET)).toThrow(
    'no names in tier B'
  )
  expect(() => parsePocketGamerRanking(page(html), POCKET)).toThrow('no tier list')
})

it('Game8: a row for each tier, with pictures or a list of names', () => {
  const table = `<table><tr><th>Tier</th><th>Digimon</th></tr>
    <tr><td><img alt="SS Rank Icon"><b>S-tier</b></td><td><a href="/x"><img alt="Durandamon Icon"></a><a href="/y"><img alt="Hydramon Icon"></a></td></tr>
    <tr><th><img alt="A Tier">A Tier</th><td>・ Triceramon<br> ・ Andromon</td></tr>
    <tr><th><img alt="S">B Tier</th><td>・ WarGreymon (SP Ver.)</td></tr></table>`
  expect(parseGame8Ranking(page(`<div class="archive-style-wrapper">${table}</div>`))).toEqual([
    ['SS', ['Durandamon', 'Hydramon']],
    ['A', ['Triceramon', 'Andromon']],
    ['S', ['WarGreymon (SP Ver.)']]
  ])
  const links = [
    'Best Buddy Tier List',
    'Best Skill Cards Tier List',
    'Best Support Digimon Tier List'
  ]
  expect([...rankingLinks(links.map((text) => ({ text, url: text }))).keys()]).toEqual([
    'Buddy',
    'Support'
  ])
})

const item = (name: string, picture = ''): string =>
  `<li><span>${picture && `<img src="/_next/image?url=%2Fimg%2Fg%2Fchars%2F${picture}.webp&amp;w=256">`}<span title="${name}">${name}</span></span></li>`
const RANKED = page(
  `<main><article><header><p>Updated 18 December 2026</p></header><h2>Tier list</h2>
   <section><h3>S</h3><ul>${item('Aria', 'aria-icon')}${item('Shoyo Hinata')}</ul></section>
   <section><h3>A</h3><ul>${item('Saya')}${item('Finn')}
     <li><span title="Iaido Slash">Iaido Slash</span><span title="New on the list on 14 December">New</span></li></ul></section>
   </article></main>`
)
const ID: AddedGameId = 'x-test-game'

it('a game gacha.gg only ranks has the characters of its tier list', async () => {
  serve({ 'https://www.gacha.gg/test-game/tier-list': RANKED })
  const [characters, tiers] = addedProviders({ id: ID, name: 'Test Game' })
  const chars = (await characters.fetch()) as Character[]
  expect(chars.map((c) => c.name)).toEqual(['Aria', 'Shoyo Hinata', 'Saya', 'Finn', 'Iaido Slash'])
  expect(chars[0].icon).toBe('https://www.gacha.gg/img/g/chars/aria-icon.webp')
  // the rest have their initials, which nothing downloads
  expect(characterImageUrls(chars)).toEqual([chars[0].icon])
  const drawn = toImgUrl(chars[1].icon)
  expect(drawn).toMatch(/^data:image\/svg\+xml,/)
  expect(decodeURIComponent(drawn)).toContain('>SH</text>')
  const list = (await tiers.fetch()) as { modes: { entries: { characterId: string }[] }[] }
  expect(list.modes[0].entries.map((e) => e.characterId)).toEqual(chars.map((c) => c.id))
})
it('one nobody ranks has none', async () => {
  serve({})
  await expect(addedProviders({ id: ID, name: 'Test Game' })[0].fetch()).rejects.toMatchObject({
    status: 404
  })
})
it('the initials leave out what is in brackets, and cannot break out of the picture', () => {
  const text = (n: string): string =>
    /<text[^>]*>(.*)<\/text>/.exec(decodeURIComponent(toImgUrl(`initials:${n}`)))![1]
  expect(text('[Symbol of Peace] All Might')).toBe('AM')
  expect(text('WarGreymon (SP Ver.)')).toBe('W')
  expect(text('<b>"&')).toBe('B')
  expect(text('…')).toBe('?')
  expect(text('Warrior of Light')).toBe('WL')
  expect(text('Y’shtola')).toBe('Y')
})
it('the ids are those of the roster, when gacha.gg has one', () => {
  const list = parsePocketGamerRanking(
    page(
      tier(1, 'S', li('Cloud', 'Gaia')) +
        tier(2, 'A', li('Kuja', 'Iroha')) +
        tier(3, 'B', li('Zidane'))
    ),
    POCKET
  )
  const cloud = { id: 'cloud-strife-1', game: ID, name: 'Cloud', rarity: 5, icon: '', art: '' }
  const ids = withIdsOf(list, [cloud]).modes[0].entries.map((e) => e.characterId)
  expect(ids).toEqual(['cloud-strife-1', null, null, null, null])
})
it('a game of Pocket Gamer has that source, in the same places as its providers', () => {
  for (const id of ['x-dissidia-duellum-final-fantasy', 'x-digimon-up', ID] as AddedGameId[]) {
    setAddedGames([{ id, name: 'G', color: '#112233' }])
    // the costs are asked for with the page of a character
    expect(KNOWN_SOURCES[id]?.filter((s) => s.kind !== 'costs')).toEqual(
      addedProviders({ id, name: 'G' }).map(({ id, kind, label }) => ({ id, kind, label }))
    )
  }
  expect(KNOWN_SOURCES['x-dissidia-duellum-final-fantasy']?.[0].label).toBe(
    'gacha.gg or PocketGamer'
  )
})

it('the builds are counted from the pages, a few at a time', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  const names = ['Aria', 'Shoyo Hinata', 'Saya', 'Finn', 'Iaido Slash']
  const url = (i: number): string => `https://game8.co/games/Test-Game/archives/${i}`
  const wrap = (body: string): string => page(`<div class="archive-style-wrapper">${body}</div>`)
  const build = wrap(
    '<h2>Best Build</h2><table><tr><th>Best Weapon</th><td>Blue Axe</td></tr></table>'
  )
  const pages: Record<string, string> = {
    'https://www.gacha.gg/test-game/tier-list': RANKED,
    'https://game8.co/games': page('<a href="/games/Test-Game">Test Game</a>'),
    'https://game8.co/games/Test-Game': page(
      names.map((n, i) => `<a href="${url(i)}">${n} Build</a>`).join('')
    )
  }
  names.forEach((_, i) => (pages[url(i)] = i === 1 ? wrap('<h2>Story</h2><p>x</p>') : build))
  serve(pages)
  const game = { id: ID, name: 'Test Game', icon: '' }
  expect((await previewGame(game))?.builds).toEqual([{ source: 'Game8', characters: 5 }])
  expect(await countBuilds(ID, 0)).toEqual({ pages: 5, next: 5, found: 4 })
  expect(await countBuilds('x-other', 0)).toBeNull()
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Promise.reject(new TypeError('offline')))
  )
  await expect(countBuilds(ID, 0)).rejects.toThrow()
})
