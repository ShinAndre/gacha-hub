import type { GameId } from './types'

export type MusicSource = 'local' | 'youtube'

export interface Playlist {
  playlistId: string
  /** name of the channel; for albums the label, as YouTube makes their channels itself */
  channel: string
  /** address of the channel, which stays when the name changes */
  channelUrl?: string
  title: string
  /** the videos to play one after the other, when the channel has no playlist of them */
  videos?: readonly string[]
}

/** What YouTube says about one video. */
export interface VideoFacts {
  author: string
  authorUrl: string
  short: boolean
}

export interface VideoAnswer {
  /** null when nothing is known */
  facts: VideoFacts | null
  /** ms after which asking again may tell more; missing when this is the final answer for now */
  retryIn?: number
}

export interface LocalTrack {
  title: string
  url: string
}

const hoyo = (playlistId: string, title: string, channel = 'HOYO-MiX'): Playlist => ({
  playlistId,
  channel,
  title
})

/** The albums Kuro Games delivers to YouTube. */
const wuwa = (playlistId: string, title: string): Playlist => ({
  playlistId,
  channel: 'KURO GAMES',
  title
})

/** The soundtracks Aniplex delivers to YouTube. The second is not among its albums, and the fourth cannot be played in Italy. */
const fate = (playlistId: string, volume: string): Playlist => ({
  playlistId,
  channel: 'Aniplex',
  title: `Original Soundtrack ${volume}`
})

/**
 * Playlists published by the studios themselves, all checked in the embedded player on 2026-12-22.
 * Silver Palace has none. The "Arknights OST5" album is left out on purpose: YouTube fills
 * 13 of its 22 tracks with uploads by private users.
 */
export const OFFICIAL_PLAYLISTS: Partial<Record<GameId, Playlist[]>> = {
  hsr: [
    hoyo('OLAK5uy_ku3XcS939EWBgoDlfVHxHNH9w_mxzUQJk', 'Let There Be Laughter (Part 3)'),
    hoyo('OLAK5uy_nPF2FpaMEapFJBLBMaczQ3E2-PViuanTE', 'Let There Be Laughter (Part 2)'),
    hoyo('OLAK5uy_mazCna8G0kskmoBTMozUSAJuxzVVfOgko', 'Let There Be Laughter (Part 1)'),
    hoyo('OLAK5uy_l9mHGZ4zhxrtWzPJlfE0RggEp0-KGpD48', 'Experience the Paths Vol. 6'),
    hoyo('OLAK5uy_m4YicVaFcheNw2grr1xuJee-ACyvLMkC4', 'Allegory of the Cave (Part 1)')
  ],
  zzz: [
    hoyo('OLAK5uy_m0lh32FFv3LutUDBB6cl61E_djbq0j8Zo', 'Hyper Commission 2.0', 'HOYO-MiX / San-Z'),
    hoyo('OLAK5uy_mqltPwsV3UCYvHhbEdSdt_UgvoHSO7Wyk', 'Hyper Commission', 'HOYO-MiX / San-Z')
  ],
  ak: [
    {
      playlistId: 'PLbuSQ8SJFnFEHL4_T9S0whD-TevceJIsl',
      channel: 'Arknights Official - Yostar',
      channelUrl: 'https://www.youtube.com/@ArknightsOfficialYostar',
      title: 'Arknights Official EP'
    }
  ],
  ef: [
    {
      playlistId: 'PL3ZV9DVJDWH4ADIYaom_LOR59cYUud9-8',
      channel: 'Arknights: Endfield',
      channelUrl: 'https://www.youtube.com/@arknightsendfieldEN',
      title: 'EP'
    }
  ],
  lc: [
    {
      playlistId: 'PL9-RBacZ4KMzFjhRY4zD7_GbwL1LgNWXD',
      channel: 'ProjectMoon Official',
      channelUrl: 'https://www.youtube.com/@ProjectMoonOfficial',
      title: 'LCB OST'
    }
  ],
  ww: [
    wuwa('OLAK5uy_m85JinPzGOR8oxmt5mCjU7xa56LoBZJts', 'Rustbound Trail, Westbound'),
    wuwa('OLAK5uy_nAkn4zHUiFLAvsu0CBqxqSjwlEyK6bhno', 'Flowers in a Dream'),
    wuwa('OLAK5uy_mdmvMqNQefMVBV4UusNrR7yunORTwVtxE', 'Stars Intertwined Vol. 4'),
    wuwa('OLAK5uy_mHzEQ8aFFeg17gevKpGxX8vJh0H7lsNRQ', 'Myriad Notes, Ever New'),
    wuwa('OLAK5uy_kjXg4Zr47-93s60n9LKfXd9TC9BUX3GuQ', 'Songs for the Waking Moon')
  ],
  fgo: [
    fate('OLAK5uy_mNo1apdiAfNvvXz-IS2Zn0oU0izdssSEM', 'III'),
    fate('OLAK5uy_kHE2o28rgA0gioCyG55ItrkChzQ3ps6tc', 'I')
  ],
  // the channel has no playlist of its music (Dec 2026): these are its two songs
  op: [
    {
      playlistId: 'outerplane-ost',
      channel: '아우터플레인 공식 채널',
      channelUrl: 'https://www.youtube.com/@OUTERPLANE_OFFICIAL',
      title: 'OUTERPLANE OST',
      videos: ['tYdxzB251gw', 'EYkE3dF94WQ']
    }
  ],
  czn: [
    {
      playlistId: 'PLrW30tpD-i8bRl9xA9ePetuNhKW6SOJd3',
      channel: 'Chaos Zero Nightmare',
      channelUrl: 'https://www.youtube.com/@ChaosZeroNightmare_EN',
      title: 'Chaos Zero Nightmare OST'
    }
  ]
}

const cznShort = {
  author: 'Chaos Zero Nightmare',
  authorUrl: 'https://www.youtube.com/@ChaosZeroNightmare_EN',
  short: true,
  checkedAt: '2026-12-22T00:00:00.000Z'
}
const privateUser = (author: string): VideoFacts & { checkedAt: string } => ({
  author,
  authorUrl: '',
  short: false,
  checkedAt: '2026-12-25T00:00:00.000Z'
})
/** Videos of the playlists above that are not played, so that they are passed over without asking YouTube. */
export const KNOWN_EXCLUDED: Readonly<Record<string, VideoFacts & { checkedAt: string }>> = {
  GxT66LIBcE8: cznShort,
  EFjtExknOME: cznShort,
  m_4RupO40C4: cznShort,
  kU0vYwnSh_k: cznShort,
  sQ_OZnqGSo4: cznShort,
  '6PzKXR62aZw': {
    ...cznShort,
    author: "Sophie's Magic Diary",
    authorUrl: 'https://www.youtube.com/@S2smd'
  },
  // Hyper Commission
  ZBM9cvABSMo: {
    ...cznShort,
    author: 'NARUMI',
    authorUrl: 'https://www.youtube.com/@narunde',
    short: false
  },
  // Rustbound Trail, Westbound: uploads by private users in place of four tracks
  'W-uPd_xTRwo': privateUser('JuelDiCamillo'),
  gxm8LhueAxc: privateUser('JuelDiCamillo'),
  'nRMW2R-HVqY': privateUser('JuelDiCamillo'),
  '2KKGmNVjBE4': privateUser('Streetwise Rhapsody')
}

/**
 * False for Shorts and for videos that the owner of a shipped playlist did not upload. In albums ("OLAK5uy_")
 * the uploaders are "Topic" channels, which YouTube creates from what the label delivers.
 */
export function isOfficialMusic(video: VideoFacts, playlist: Playlist): boolean {
  if (video.short) return false
  return (
    video.author === playlist.channel ||
    video.authorUrl.toLowerCase() === playlist.channelUrl?.toLowerCase() ||
    (playlist.playlistId.startsWith('OLAK5uy_') && video.author.endsWith(' - Topic'))
  )
}

const YOUTUBE_HOSTS = [
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be'
]
/** Watch later and the lists of liked videos (LL alone or followed by the channel). */
const isPrivateList = (id: string): boolean => id === 'WL' || id === 'LM' || id.startsWith('LL')

/** An id that others can open too: no mixes (RD...), which YouTube makes up for each viewer. */
export const isPlaylistId = (id: string): boolean =>
  /^[A-Za-z0-9_-]{13,64}$/.test(id) && !id.startsWith('RD') && !isPrivateList(id)

/** Playlist id in what the user pasted, a link or the id itself, or why it cannot be used. */
export function parsePlaylist(text: string): { id: string } | { error: string } {
  let id = text.trim()
  if (!id) return { error: 'Paste a YouTube playlist link or its id' }
  if (/[:/.]/.test(id)) {
    let url: URL | null = null
    try {
      url = new URL(id)
    } catch {
      // not a link at all, answered below
    }
    if (
      url?.protocol !== 'https:' ||
      !YOUTUBE_HOSTS.includes(url.host) || // with the port, if it is not the usual one
      url.username ||
      url.password
    )
      return { error: 'This is not a YouTube link. It must start with https://' }
    id = url.searchParams.get('list') ?? ''
    if (!id) return { error: 'This link has no playlist' }
  }
  if (isPrivateList(id))
    return { error: 'Only you can open this list. Choose a public or unlisted playlist.' }
  if (id.startsWith('RD'))
    return { error: 'YouTube mixes change all the time. Choose a playlist instead.' }
  return isPlaylistId(id) ? { id } : { error: 'This is not a playlist id' }
}

/** The saved choice while it is available, otherwise local files, otherwise YouTube. */
export function chooseSource(
  saved: MusicSource | undefined,
  available: Record<MusicSource, boolean>
): MusicSource | null {
  if (saved && available[saved]) return saved
  return available.local ? 'local' : available.youtube ? 'youtube' : null
}
