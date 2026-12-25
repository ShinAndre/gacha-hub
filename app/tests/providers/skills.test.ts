import { afterEach, describe, expect, it, vi } from 'vitest'
import { HttpError } from '../../src/main/http'
import { parseWikiPage, readWiki } from '../../src/main/providers/skills-hoyowiki'
import chosen from '../../src/main/providers/skill-videos.json'
import {
  chosenVideos,
  parseSkillVideos,
  youtubeSkills
} from '../../src/main/providers/skills-youtube'
import { SkillBookSchema } from '../../src/shared/schemas'
import { skillsOf, type SkillBook, type SkillEntry } from '../../src/shared/skills'
import { isAddedId, slugOf } from '../../src/shared/added-id'
import { SKILLS_OF_ADDED } from '../../src/shared/skills-label'
import { KNOWN_SOURCES } from '../../src/shared/sources'
import type { Character, GameId } from '../../src/shared/types'

const gif = (n: string): string => `https://act.test/${n}.gif`
const answer = (part: string, data: unknown, menu: string, name = 'Somebody '): string =>
  JSON.stringify({
    retcode: 0,
    data: {
      page: {
        name,
        menu_id: menu,
        modules: [{ components: [{ component_id: part, data: JSON.stringify(data) }] }]
      }
    }
  })
const point = (type: string, title: string, img = '', imgs: unknown = null): unknown => ({
  title,
  img,
  trace_imgs: imgs,
  icon: 'https://act.test/i.png',
  desc: `<p><strong><span>${type}</span></strong></p><p>[AoE]</p><p>Deals <b>Ice DMG</b><br>to  all.</p>`
})
const kafka = {
  points: {
    '': { title: '', desc: '' },
    A: point('Ultimate', 'Boom', gif('old'), [{ url: gif('boom'), description: 'Boom first' }]),
    B: point('Talent', 'Always'),
    C: point('Basic Attack', 'Hit', gif('hit')),
    B1: { title: 'ATK Boost', desc: '<p>ATK increases by 4%</p>' }
  }
}

describe('HoYoWiki, Star Rail', () => {
  const skillsIn = (data: unknown): ReturnType<typeof parseWikiPage> =>
    parseWikiPage(answer('trace', data, '104'), 'hsr')

  it('gives the skills in the order of the game, without the other traces', () => {
    const page = skillsIn(kafka)!
    expect(page.name).toBe('Somebody')
    expect(page.skills.map((s) => [s.type, s.name])).toEqual([
      ['Basic ATK', 'Hit'],
      ['Ultimate', 'Boom'],
      ['Talent', 'Always']
    ])
    expect(page.skills[0]).toEqual({
      name: 'Hit',
      type: 'Basic ATK',
      text: '[AoE]\nDeals Ice DMG\nto all.',
      icon: 'https://act.test/i.png',
      clips: [{ url: gif('hit') }]
    })
  })
  it('the single animation is a leftover when there is a list', () => {
    expect(skillsIn(kafka)!.skills[1].clips).toEqual([{ url: gif('boom'), note: 'Boom first' }])
  })
  it('an improved character shows the new skills, with the earlier animation where there is no new one', () => {
    const data = {
      ...kafka,
      isEnhanced: true,
      pointsEnhanced: { A: point('Ultimate', 'Bigger boom'), C: point('Basic ATK', 'Hit') }
    }
    expect(skillsIn(data)!.skills.map((s) => [s.name, s.clips[0].url])).toEqual([
      ['Hit', gif('hit')],
      ['Bigger boom', gif('boom')]
    ])
    // announced but still empty
    expect(skillsIn({ ...data, pointsEnhanced: { '': {} } })!.skills).toHaveLength(3)
  })
  it('no address that is not https, no picture in place of an animation', () => {
    const data = {
      points: { A: point('Skill', 'X', 'http://a.test/x.gif', [{ url: 'https://a/x.png' }]) }
    }
    expect(skillsIn(data)!.skills[0].clips).toEqual([])
  })
})

it('HoYoWiki, Zenless Zone Zero: name, type and the buttons drawn in the text', () => {
  const data = {
    list: [
      {
        title: 'Dodge',
        icon_url: 'https://act.test/dodge.png',
        children: [
          {
            title: 'Dash Attack: Jack in the Box',
            desc: '<p>Press <custom-icon iconid="icon_normal"></custom-icon> now.</p>',
            talent_imgs: [{ url: gif('dash'), description: '' }]
          },
          { title: 'Guard', desc: '<p>Blocks.</p>' },
          { title: 'Empty', desc: '' }
        ]
      }
    ]
  }
  expect(parseWikiPage(answer('agent_talent', data, '8'), 'zzz')!.skills).toEqual([
    {
      type: 'Dash Attack',
      name: 'Jack in the Box',
      text: 'Press [Basic Attack] now.',
      icon: 'https://act.test/dodge.png',
      clips: [{ url: gif('dash') }]
    },
    { type: 'Dodge', name: 'Guard', text: 'Blocks.', icon: 'https://act.test/dodge.png', clips: [] }
  ])
})

describe('reading the wiki', () => {
  const NOW = new Date('2026-12-24T10:00:00Z')
  const LAST = 11116
  const none = '{"retcode":404,"message":"not found"}'
  const other = answer('x', {}, '107', 'A light cone')
  const page = (name: string): string => answer('trace', kafka, '104', name)
  afterEach(() => vi.restoreAllMocks())

  it('finds the characters published after the last page known, and says so to the next update', async () => {
    const asked: number[] = []
    const get = async (id: number): Promise<string> => {
      asked.push(id)
      if (id <= LAST) return page(`C${id}`)
      if (id === LAST + 1 || id === LAST + 4) return other
      return id === LAST + 6 ? page('Newcomer') : none
    }
    const book = await readWiki('hsr', undefined, get, NOW)
    expect(SkillBookSchema.parse(book)).toEqual(book)
    expect(book.entries.at(-1)).toMatchObject({
      name: 'Newcomer',
      url: 'https://wiki.hoyolab.com/pc/hsr/entry/11122',
      readAt: NOW.toISOString()
    })
    expect(book.entries).toHaveLength(100)
    expect(book.pages).toEqual({ last: LAST + 6, absent: [LAST + 2, LAST + 3, LAST + 5] })

    // an hour later: no page of a character again, only what may have been published meanwhile
    asked.length = 0
    const later = async (id: number): Promise<string> => {
      asked.push(id)
      return id === LAST + 3 ? page('Late') : none
    }
    const again = await readWiki('hsr', book, later, new Date(NOW.getTime() + 3_600_000))
    expect(asked.slice(0, 4)).toEqual([LAST + 2, LAST + 3, LAST + 5, LAST + 7])
    expect(asked).toHaveLength(3 + 25)
    expect(again.entries).toHaveLength(101)
    expect(again.pages).toEqual({ last: LAST + 6, absent: [LAST + 2, LAST + 5] })

    // the day after, all of them
    asked.length = 0
    await readWiki('hsr', again, get, new Date(NOW.getTime() + 24 * 3_600_000))
    expect(asked.filter((id) => id <= LAST)).toHaveLength(99)
  })

  const saved = (): Promise<SkillBook> =>
    readWiki('hsr', undefined, async (id) => (id <= LAST ? page(`C${id}`) : none), NOW)
  const TOMORROW = new Date(NOW.getTime() + 24 * 3_600_000)

  it('keeps what it had of the pages that do not answer, and does not insist', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const before = await saved()
    const get = vi.fn(async (id: number): Promise<string> => {
      throw new HttpError('down', String(id))
    })
    expect(await readWiki('hsr', before, get, TOMORROW)).toEqual(before)
    expect(get).toHaveBeenCalledTimes(3)
    await expect(readWiki('hsr', undefined, get, NOW)).rejects.toThrow('down')
  })
  it('refuses pages that all lose their skills; one alone keeps the earlier ones', async () => {
    const before = await saved()
    const empty = (id: number): string => answer('trace', {}, '104', `C${id}`)
    await expect(readWiki('hsr', before, async (id) => empty(id), TOMORROW)).rejects.toThrow(
      'layout changed'
    )
    const first = Number(before.entries[0].url.split('/').at(-1))
    const after = await readWiki(
      'hsr',
      before,
      async (id) => (id === first ? empty(id) : id <= LAST ? page(`C${id}`) : none),
      TOMORROW
    )
    expect(after.entries[0]).toEqual(before.entries[0])
  })
  it('an answer that is not understood is no missing page', () => {
    expect(() => parseWikiPage('{"retcode":-1}', 'hsr')).toThrow('not understood')
  })
})

describe('combat videos of YouTube', () => {
  const list = (...titles: string[]): string => {
    const items = titles.map((content, i) => ({
      lockupViewModel: {
        contentId: `video-0000${i}`,
        metadata: { lockupMetadataViewModel: { title: { content } } }
      }
    }))
    return `<script>var ytInitialData = ${JSON.stringify({ a: [{ items }] })};</script>`
  }
  const feed = { by: 'C', official: true, title: /Demo[: -]+(.+)$/ }
  it('reads the names in the titles', () => {
    const entries = parseSkillVideos(
      list('Combat Demo: Laevatain', 'Combat Demo - Mi Fu', 'Something else'),
      feed
    )
    expect(SkillBookSchema.parse({ source: 'S', entries }).entries.map((e) => e.name)).toEqual([
      'Laevatain',
      'Mi Fu'
    ])
    expect(entries[1].videos).toEqual([{ id: 'video-00001', by: 'C', official: true }])
  })
  it('a page without them is an error', () => {
    expect(() => parseSkillVideos(list('Trailer'), feed)).toThrow('no combat video')
    expect(() => parseSkillVideos('<html>', feed)).toThrow('no list')
  })
  it('a playlist that does not answer costs nothing: the videos of the last time stay', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 429 }))
    )
    const { fetch, schema } = youtubeSkills('ef')
    const last = parseSkillVideos(list('Demo: Mi Fu'), { ...feed, by: 'Arknights: Endfield' })
    const book = await fetch(undefined, undefined, async () => ({ source: 'S', entries: last }))
    expect(schema.parse(book).entries).toEqual([...last, ...chosenVideos('ef')])
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })
  it('those chosen are whole, once each, and only of games that show them', () => {
    for (const game of Object.keys(chosen) as GameId[]) {
      const entries = chosenVideos(game)
      SkillBookSchema.parse({ source: 'S', entries })
      for (const { character, videos } of entries) {
        expect(new Set(videos!.map((v) => v.id)).size, character).toBe(videos!.length)
        for (const v of videos!) if (v.end) expect(v.end, v.id).toBeGreaterThan(v.start ?? 0)
      }
      const known = isAddedId(game)
        ? SKILLS_OF_ADDED.has(slugOf(game))
        : KNOWN_SOURCES[game]!.some((s) => s.kind === 'skills' && /YouTube/.test(s.label))
      expect(known, game).toBe(true)
    }
  })
})

describe('skillsOf', () => {
  const who = (game: GameId, ...names: string[]): Character[] =>
    names.map((name) => ({ id: name, game, name, rarity: 5, icon: '', art: '' }))
  const book = (...names: string[]): SkillBook => ({
    source: 'S',
    entries: names.map((name) => ({ name, url: '', skills: [] }))
  })
  const match = (chars: Character[], b: SkillBook): (string | undefined)[] =>
    chars.map((c) => skillsOf(c, chars, b)?.name)

  it('knows the full names of Zenless Zone Zero', () => {
    const chars = who(
      'zzz',
      'Ellen',
      'Anby',
      'Soldier 0 - Anby',
      'Lucy',
      'Nekomata',
      'Orphie & Magus'
    )
    const names = ['Ellen Joe', 'Anby Demara', 'Soldier 0 - Anby', 'Luciana de Montefio']
    const more = ['Nekomiya Mana', 'Orphie Magnusson & "Magus"']
    expect(match(chars, book(...names, ...more))).toEqual([...names, ...more])
  })
  it('never guesses between two, and gives nobody the skills of another', () => {
    expect(match(who('zzz', 'Ellen'), book('Ellen Joe', 'Ellen Two'))).toEqual([undefined])
    expect(match(who('hsr', 'Firefly', 'Robin'), book('Firefly • Afterflare', 'Firefly'))).toEqual([
      'Firefly',
      undefined
    ])
  })
  it('knows the Trailblazer of each path', () => {
    const chars = who('hsr', 'Trailblazer (Destruction)', 'Trailblazer (Harmony)')
    const names = ['Trailblazer - The Destruction', 'Trailblazer - The Harmony']
    expect(match(chars, book(...names))).toEqual(names)
  })
  it('videos: by the id, the official one first, never those of another version', () => {
    const video = (id: string, official = false): NonNullable<SkillEntry['videos']>[number] => ({
      id,
      by: 'C',
      official
    })
    const entry = (name: string, ...videos: ReturnType<typeof video>[]): SkillEntry => ({
      name,
      url: '',
      skills: [],
      videos
    })
    const chars = who('ak', 'Skadi', 'Ifrit')
    const entries = [
      entry('Skadi', video('two', true)),
      { ...entry('x', video('one'), video('two', true)), character: 'Skadi' },
      entry('Skadi', video('five')),
      entry('Skadi the Corrupting Heart', video('three')),
      entry('Ifrit the Other', video('four'))
    ]
    const found = skillsOf(chars[0], chars, { source: 'S', entries })!
    expect([found.name, found.videos!.map((v) => v.id)]).toEqual(['Skadi', ['two', 'one']])
    expect(skillsOf(chars[1], chars, { source: 'S', entries })).toBeNull()
  })
})
