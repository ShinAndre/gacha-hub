import { embedUrl } from '../../src/renderer/src/components/youtubeFrame'
import { describe, expect, it } from 'vitest'
import {
  isOfficialMusic,
  isPlaylistId,
  OFFICIAL_PLAYLISTS,
  parsePlaylist,
  type Playlist
} from '../../src/shared/music'

const ID = 'PLrW30tpD-i8bRl9xA9ePetuNhKW6SOJd3'

describe('parsePlaylist', () => {
  it.each([
    ID,
    `  ${ID}\n`,
    `https://www.youtube.com/playlist?list=${ID}`,
    `https://youtube.com/playlist?list=${ID}&si=abc`,
    `https://m.youtube.com/watch?v=GxT66LIBcE8&list=${ID}&index=2`,
    `https://music.youtube.com/playlist?list=${ID}`,
    `https://youtu.be/GxT66LIBcE8?list=${ID}`,
    `https://www.youtube.com:443/playlist?list=${ID}`
  ])('accepts %s', (text) => expect(parsePlaylist(text)).toEqual({ id: ID }))

  it.each([
    ['https://www.youtube.com/watch?v=GxT66LIBcE8', 'This link has no playlist'],
    ['https://youtu.be/GxT66LIBcE8', 'This link has no playlist'],
    ['https://www.youtube.com/playlist?list=', 'This link has no playlist'],
    [`https://example.com/playlist?list=${ID}`, 'This is not a YouTube link'],
    [`https://youtube.com.evil.test/playlist?list=${ID}`, 'This is not a YouTube link'],
    [`https://youtube.com@evil.test/playlist?list=${ID}`, 'This is not a YouTube link'],
    [`https://notyoutube.com/playlist?list=${ID}`, 'This is not a YouTube link'],
    [`http://www.youtube.com/playlist?list=${ID}`, 'This is not a YouTube link'],
    [`https://user@www.youtube.com/playlist?list=${ID}`, 'This is not a YouTube link'],
    [`https://user:pw@www.youtube.com/playlist?list=${ID}`, 'This is not a YouTube link'],
    [`https://www.youtube.com:8443/playlist?list=${ID}`, 'This is not a YouTube link'],
    [`javascript:alert(1)//list=${ID}`, 'This is not a YouTube link'],
    ['', 'Paste a YouTube playlist link or its id'],
    ['GxT66LIBcE8', 'This is not a playlist id'],
    ['x'.repeat(65), 'This is not a playlist id'],
    ['https://www.youtube.com/playlist?list=PL%3Cscript%3Ealert', 'This is not a playlist id']
  ])('refuses %s', (text, error) => {
    const r = parsePlaylist(text)
    expect('error' in r && r.error).toContain(error)
  })

  it.each(['WL', 'LL', 'LM', 'LLUCJ4yjqc1XuGgiE35NsSSkYA'])(
    'refuses %s, which only its owner can open',
    (id) => {
      for (const text of [id, `https://www.youtube.com/playlist?list=${id}`])
        expect(parsePlaylist(text)).toEqual({
          error: 'Only you can open this list. Choose a public or unlisted playlist.'
        })
    }
  )
  it('refuses automatic mixes', () => {
    for (const text of [
      'RDGxT66LIBcE8',
      'https://www.youtube.com/watch?v=GxT66LIBcE8&list=RDGxT66LIBcE8'
    ])
      expect(parsePlaylist(text)).toEqual({
        error: 'YouTube mixes change all the time. Choose a playlist instead.'
      })
  })
})

it('isPlaylistId', () => {
  expect(isPlaylistId(ID)).toBe(true)
  for (const bad of [
    '',
    'WL',
    'RDGxT66LIBcE8',
    'LLUCJ4yjqc1XuGgiE35NsSSkYA',
    'x'.repeat(12),
    'x'.repeat(65),
    `${ID}&a=b`,
    `${ID}\n`
  ])
    expect(isPlaylistId(bad)).toBe(false)
})

it('every shipped playlist has a valid id', () => {
  for (const p of Object.values(OFFICIAL_PLAYLISTS).flatMap((list) => list ?? []))
    expect(isPlaylistId(p.playlistId)).toBe(true)
})

it('songs without a playlist are asked for by their videos', () => {
  const [op] = OFFICIAL_PLAYLISTS.op!
  expect(embedUrl(op)).toContain('/embed/tYdxzB251gw?playlist=tYdxzB251gw%2CEYkE3dF94WQ&')
  expect(embedUrl(OFFICIAL_PLAYLISTS.czn![0])).toContain('/embed/videoseries?list=PLrW30tpD')
})

describe('isOfficialMusic', () => {
  const czn = OFFICIAL_PLAYLISTS.czn![0]
  const album = OFFICIAL_PLAYLISTS.zzz![0]
  const by = (
    author: string,
    authorUrl = 'https://www.youtube.com/@x',
    short = false
  ): Parameters<typeof isOfficialMusic>[0] => ({
    author,
    authorUrl,
    short
  })
  it.each<[string, Playlist, ReturnType<typeof by>, boolean]>([
    ['the studio', czn, by('Chaos Zero Nightmare'), true],
    [
      'the studio under a new name',
      czn,
      by('CZN', 'https://www.youtube.com/@chaoszeronightmare_en'),
      true
    ],
    ['a Short of the studio', czn, by('Chaos Zero Nightmare', undefined, true), false],
    ['a fan in a studio playlist', czn, by("Sophie's Magic Diary"), false],
    ['a topic channel in a studio playlist', czn, by('Somebody - Topic'), false],
    ['a topic channel in an album', album, by('Sān-Z - Topic'), true],
    ['a copy in an album', album, by('NARUMI'), false]
  ])('%s', (_n, playlist, facts, expected) =>
    expect(isOfficialMusic(facts, playlist)).toBe(expected)
  )
})
