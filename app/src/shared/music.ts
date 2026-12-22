import type { GameId } from './types'

export type MusicSource = 'local' | 'youtube'

export interface Playlist {
  playlistId: string
  channel: string
  title: string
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
const browndust = (playlistId: string, title: string): Playlist => ({
  playlistId,
  channel: 'BrownDust2',
  title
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
      title: 'Arknights Official EP'
    }
  ],
  ef: [
    {
      playlistId: 'PL3ZV9DVJDWH4ADIYaom_LOR59cYUud9-8',
      channel: 'Arknights: Endfield',
      title: 'EP'
    }
  ],
  bd2: [
    browndust('PLCHSn3xX8l25hgmy0Ofp4KbE0Js0BYCyw', 'OST Playlist'),
    browndust('PLCHSn3xX8l24siH6VUWoolub6gzlU2Irg', 'BGM Playlist')
  ],
  czn: [
    {
      playlistId: 'PLrW30tpD-i8bRl9xA9ePetuNhKW6SOJd3',
      channel: 'Chaos Zero Nightmare',
      title: 'Chaos Zero Nightmare OST'
    }
  ]
}

/** The saved choice while it is available, otherwise local files, otherwise YouTube. */
export function chooseSource(
  saved: MusicSource | undefined,
  available: Record<MusicSource, boolean>
): MusicSource | null {
  if (saved && available[saved]) return saved
  return available.local ? 'local' : available.youtube ? 'youtube' : null
}
