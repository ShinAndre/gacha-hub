import { AUTHORS, marksIn, type ListedVideo, type Mark } from '../../../shared/stage-videos'
import { playlistVideos } from '../skills-youtube'
import list from './guide-videos.json'

/** Everything the two channels had published on Arknights in December 2026; the newer ones are read from YouTube. */
export const LISTED = list as ListedVideo[]

/** The list of the last hundred videos of each channel. */
export const UPLOADS: Record<(typeof AUTHORS)[number], string> = {
  KyoStinV: 'UUWwuijyo4x78iXup5hOvkbw',
  Eckogen: 'UUdZ_vbPUXSCg1p2nHeFad3Q'
}
export const uploadsUrl = (author: (typeof AUTHORS)[number]): string =>
  `https://www.youtube.com/playlist?list=${UPLOADS[author]}&hl=en`
export const watchUrl = (id: string): string => `https://www.youtube.com/watch?v=${id}&hl=en`

const OTHER = /endfield|showcase|pulling|summoning|paradox|banner|trailer/i
const NAMES_A_STAGE = /\d-\d|\b[A-Z]{2,4}-|annihilation|chapter \d/i

export function parseUploads(html: string, author: number): ListedVideo[] {
  const videos = playlistVideos(html)
  if (!videos.length) throw new Error('YouTube: no video in the list (layout changed?)')
  return videos.flatMap(({ id, title }): ListedVideo[] =>
    /^[\w-]{11}$/.test(id) &&
    /arknights/i.test(title) &&
    !OTHER.test(title) &&
    NAMES_A_STAGE.test(title)
      ? [[id, author, title]]
      : []
  )
}

/** The moments written under a video. */
export function parseMarks(html: string): Mark[] {
  const text = /"shortDescription":("(?:[^"\\]|\\.)*")/.exec(html)?.[1]
  if (!text) throw new Error('YouTube: no description in the page (layout changed?)')
  return marksIn(JSON.parse(text) as string)
}
