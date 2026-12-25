import { describe, expect, it, vi } from 'vitest'
import {
  characterFields,
  fetchRosterPages,
  parseRosterPages
} from '../../src/main/providers/gachagg'

const { fetchText } = vi.hoisted(() => ({ fetchText: vi.fn<(url: string) => Promise<string>>() }))
vi.mock('../../src/main/http', () => ({ fetchText }))

type Raw = Record<string, unknown>
const raw = (slug: string, more: Raw = {}): Raw => ({
  slug,
  name: slug.toUpperCase(),
  imageUrl: `/img/x/${slug}-face.webp`,
  card: `/img/x/${slug}-card.webp`,
  rarityLabel: '5-star',
  element: 'Ignis',
  role: 'Hero',
  ...more
})
const page = (chars: Raw[], info: Raw = {}): string => {
  const data = JSON.stringify([
    '$',
    'div',
    null,
    { children: [{ chars, total: chars.length, page: 1, pages: 1, ...info }] }
  ])
  // the site splits its data over several scripts, also in the middle of a line
  const text = `1:"other"\n2a:${data}\n3:null\n`
  const push = (part: string): string =>
    `<script>self.__next_f.push(${JSON.stringify([1, part])})</script>`
  return `<script>self.__next_f.push([0])</script>${push(text.slice(0, 40))}${push(text.slice(40))}`
}

describe('characterFields', () => {
  const portrait = (game: 'lc' | 'czn' | 'sp', art: string): string | undefined =>
    characterFields(game, { slug: 'a', name: 'A', icon: 'https://x/a-face.webp', art, rarity: 5 })
      .portrait
  it('builds the address of the whole figure from the known one', () => {
    expect(portrait('lc', 'https://x/id/thumb/10216.webp')).toBe('https://x/id/info/10216.webp')
    expect(portrait('czn', 'https://x/mei-lin-tile.webp')).toBe('https://x/mei-lin-splash.webp')
    expect(portrait('sp', 'https://x/rex-card.webp')).toBe('https://x/rex-full.webp')
  })
  it('the whole figure has no version number', () => {
    expect(portrait('sp', 'https://x/lorin-v2-card.webp')).toBe('https://x/lorin-full.webp')
  })
  it('keeps the known picture when its address has another form', () => {
    expect(portrait('sp', 'https://x/rex.png')).toBe('https://x/rex.png')
  })
})

describe('parseRosterPages', () => {
  it('leaves out the empty entries of a game added by the person, however many', () => {
    const stub = (slug: string): Record<string, unknown> =>
      raw(slug, { imageUrl: null, card: null })
    const list = [raw('a'), raw('b'), stub('c'), stub('d'), stub('e'), stub('f')]
    expect(parseRosterPages([page(list)], true).map((e) => e.slug)).toEqual(['a', 'b'])
    // in a game of the app they are a change to look at
    expect(() => parseRosterPages([page(list)])).toThrow('without name or picture')
    // a field with another name is not an empty entry
    const renamed = list.map((c) => ({ ...c, imageUrl: undefined, card: undefined }))
    expect(() => parseRosterPages([page(renamed)], true)).toThrow('format changed')
  })
  it('reads what the page states, with the picture addresses as they are', () => {
    expect(parseRosterPages([page([raw('a', { name: '"A" [B]' })])])).toEqual([
      {
        slug: 'a',
        name: 'A [B]',
        icon: 'https://www.gacha.gg/img/x/a-face.webp',
        art: 'https://www.gacha.gg/img/x/a-card.webp',
        rarity: 5,
        element: 'Ignis',
        role: 'Hero'
      }
    ])
  })
  it('leaves out what it does not state', () => {
    const [c] = parseRosterPages([
      page([raw('a', { element: null, role: undefined, rarityLabel: 'Limited' })])
    ])
    expect(c).not.toHaveProperty('element')
    expect(c).not.toHaveProperty('role')
    expect(c.rarity).toBe(0)
  })
  it('uses one picture for both when the other is missing', () => {
    const list = parseRosterPages([
      page([raw('a', { card: null }), raw('b', { imageUrl: undefined })])
    ])
    expect(list.map((c) => [c.icon, c.art].map((u) => u.split('/').pop()))).toEqual([
      ['a-face.webp', 'a-face.webp'],
      ['b-card.webp', 'b-card.webp']
    ])
  })
  it.each(['card', 'imageUrl'])(
    'refuses a roster whose field "%s" is renamed, instead of using the other picture for all',
    (field) => {
      const list = ['a', 'b', 'c'].map((slug) => {
        const { [field]: value, ...rest } = raw(slug)
        return { ...rest, picture: value }
      })
      expect(() => parseRosterPages([page(list)])).toThrow(
        new RegExp(`gacha\\.gg: 3 of 3 characters without ${field}`)
      )
      // up to half of them: these characters show their other picture
      const some = parseRosterPages([page([...list, raw('d'), raw('e'), raw('f')])])
      expect(some.map((c) => c.icon === c.art)).toEqual([true, true, true, false, false, false])
      expect(() => parseRosterPages([page([...list, raw('d'), raw('e')])])).toThrow(/3 of 5/)
    }
  )
  it('does not add up the two fields', () => {
    const list = [
      raw('a', { card: null }),
      raw('b', { card: null }),
      raw('c', { imageUrl: null }),
      raw('d', { imageUrl: null })
    ]
    expect(parseRosterPages([page(list)])).toHaveLength(4)
  })
  it('takes "$undefined" for a missing value', () => {
    const none = '$undefined'
    const [a, b] = parseRosterPages([
      page([
        raw('a', { element: none, role: none, card: none }),
        raw('b', { name: none }),
        raw('c', { slug: none })
      ])
    ])
    expect(b).toBeUndefined()
    expect(a).not.toHaveProperty('element')
    expect(a).not.toHaveProperty('role')
    expect(a.art).toBe(a.icon)
  })
  it('skips one or two characters without name or picture, and refuses more', () => {
    const bad = [
      raw('b', { name: '' }),
      raw('c', { imageUrl: null, card: 'https://elsewhere.test/c.webp' })
    ]
    expect(parseRosterPages([page([raw('a'), ...bad])]).map((c) => c.slug)).toEqual(['a'])
    expect(() =>
      parseRosterPages([page([raw('a'), ...bad, raw('d', { slug: undefined })])])
    ).toThrow(/gacha\.gg.*3/)
  })
  it('joins the pages and throws when characters are missing or repeated', () => {
    const [one, two] = [
      page([raw('a'), raw('b')], { total: 3, pages: 2 }),
      page([raw('c')], { total: 3, page: 2, pages: 2 })
    ]
    expect(parseRosterPages([one, two]).map((c) => c.slug)).toEqual(['a', 'b', 'c'])
    expect(() => parseRosterPages([one])).toThrow(/2 of 3/)
    expect(() => parseRosterPages([one, one])).toThrow(/gacha\.gg/)
    expect(() => parseRosterPages([page([raw('a')], { total: undefined })])).toThrow(/gacha\.gg/)
  })
  it('throws without the data', () => {
    expect(() => parseRosterPages(['<html></html>'])).toThrow(/gacha\.gg/)
    expect(() => parseRosterPages([page([raw('a')]).replaceAll('chars', 'units')])).toThrow(
      /gacha\.gg/
    )
  })
})

describe('fetchRosterPages', () => {
  it('asks for every page the first one announces', async () => {
    const pages = [
      page([raw('a')], { total: 2, pages: 2 }),
      page([raw('b')], { total: 2, page: 2, pages: 2 })
    ]
    fetchText.mockImplementation(async (url) => pages[url.endsWith('/page/2') ? 1 : 0])
    expect(await fetchRosterPages('some-game')).toEqual(pages)
    expect(fetchText.mock.calls.map(([url]) => url)).toEqual([
      'https://www.gacha.gg/some-game/characters',
      'https://www.gacha.gg/some-game/characters/page/2'
    ])
  })
  it('does not follow an absurd number of pages', async () => {
    fetchText.mockResolvedValue(page([raw('a')], { pages: 5000 }))
    await expect(fetchRosterPages('some-game')).rejects.toThrow(/gacha\.gg.*5000/)
  })
})
