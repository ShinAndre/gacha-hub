import { createSteady, type Reading } from '../../shared/live-help'
import type { Row } from '../../shared/field'
import {
  isCooling,
  nameCard,
  nameCooling,
  printOf,
  SEEN,
  type Face,
  type Print
} from '../../shared/read-cards'
import { readKills, readPoints, type Grey } from '../../shared/read-numbers'

/** Where things are when the game is 1920x1080, and how tall the digits. */
export const KILLS = { x: 816, y: 20, w: 124, h: 42, digit: 22 }
export const POINTS = { x: 1808, y: 775, w: 100, h: 63, digit: 44 }
/** The title of a stage: while it loads, and in the panel that opens when it is picked. */
export const TITLES = [
  { box: { x: 480, y: 480, w: 960, h: 290 }, from: 'centre' },
  { box: { x: 1240, y: 100, w: 322, h: 112 }, from: 'side' }
] as const
/** The cards: squares in a row from the right corner, smaller when they would not fit. */
const CARDS = { side: 160, bottom: 1075, most: 12 }
const MOST_CARDS = 16
/** A card goes up when it is picked. */
const RAISED = 20

const TITLE_BAR = 60
const EVERY = 500
const LOOK_AGAIN = 5000
/** Looks between two attempts to read a title, and to name unknown cards among all the operators. */
const NOW_AND_THEN = 3

type Box = { x: number; y: number; w: number; h: number }
type From = 'top' | 'corner' | 'centre' | 'side'

/** The same places in a picture of another size: each part of the game holds to a side of the screen. */
export function placeIn(box: Box, from: From, width: number, height: number): Box {
  // a window that is not full screen comes with its title bar on top of a 16:9 picture
  const extra = height - (width * 9) / 16
  const bar = extra > 0 && extra <= TITLE_BAR ? extra : 0
  const scale = Math.min(width / 1920, (height - bar) / 1080)
  const middle = from === 'top' || from === 'centre'
  const y = {
    top: bar + box.y * scale,
    side: bar + box.y * scale,
    centre: bar + (height - bar) / 2 + (box.y - 540) * scale,
    corner: height - (1080 - box.y) * scale
  }
  return {
    x: middle ? width / 2 + (box.x - 960) * scale : width - (1920 - box.x) * scale,
    y: y[from],
    w: box.w * scale,
    h: box.h * scale
  }
}

/** A part of the picture, always as large as it is at 1920x1080. */
function cut(video: HTMLVideoElement, box: Box, from: From): ImageData | null {
  const p = placeIn(box, from, video.videoWidth, video.videoHeight)
  const [w, h] = [Math.round(box.w), Math.round(box.h)]
  const c = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true })
  if (!c) return null
  c.imageSmoothingQuality = 'high'
  c.drawImage(video, p.x, p.y, p.w, p.h, 0, 0, w, h)
  return c.getImageData(0, 0, w, h)
}

function greyOf(video: HTMLVideoElement, box: Box, from: From): Grey {
  const picture = cut(video, box, from)
  if (!picture) return { w: 0, h: 0, px: new Uint8Array() }
  const { width: w, height: h, data } = picture
  const px = new Uint8Array(w * h)
  for (let i = 0; i < px.length; i++)
    px[i] = Math.min(data[4 * i], data[4 * i + 1], data[4 * i + 2])
  return { w, h, px }
}

/** White words on a dark ground, and little else: the rest is not worth reading. */
export function mayBeTitle({ px }: Grey): boolean {
  if (px.length === 0) return false
  const sorted = Uint8Array.from(px).sort()
  const bright = (sorted.length - sorted.findIndex((v) => v > 170)) / px.length
  // -1: nothing is bright, and the part is over 1
  return sorted[sorted.length >> 1] < 70 && bright > 0.003 && bright < 0.2
}

/** Names the cards of a row, from the right. `getPrint`: the card at a place, as it is or picked. */
export function readRow(
  getPrint: (place: number, raised: boolean) => Print,
  places: number,
  faces: Face[],
  team: ReadonlySet<string>,
  /** the cards nobody of the team has are looked for among everybody */
  everybody: boolean
): Row {
  const own = faces.filter((f) => team.has(f.id))
  return Array.from({ length: places }, (_, place) => {
    const card = getPrint(place, false)
    const known = nameCard(card, own) ?? nameCard(getPrint(place, true), own)
    if (known) return known
    // after the faces: red hair looks like it too
    const cooling = isCooling(card) ? nameCooling(card, own) : null
    if (cooling) return { id: cooling, state: 'cooling' as const }
    return everybody ? (nameCard(card, faces) ?? nameCard(getPrint(place, true), faces)) : null
  })
}

const rowOf = (
  video: HTMLVideoElement,
  count: number,
  faces: Face[],
  team: ReadonlySet<string>,
  everybody: boolean
): Row => {
  const side = Math.min(CARDS.side, 1920 / count)
  const top = CARDS.bottom - side - RAISED
  const strip = cut(video, { x: 0, y: top, w: 1920, h: side + RAISED }, 'corner')
  if (!strip) return []
  const picture = { w: strip.width, h: strip.height, px: strip.data }
  return readRow(
    (place, raised) =>
      printOf(picture, {
        x: 1920 - side * (place + 1) + side * SEEN.x,
        y: (raised ? 0 : RAISED) + side * SEEN.y,
        w: side * SEEN.w,
        h: side * SEEN.h
      }),
    count,
    faces,
    team,
    everybody
  )
}

async function watch(id: string): Promise<HTMLVideoElement> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    // the way Electron names a window; not part of the standard types
    video: {
      mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: id, maxFrameRate: 5 }
    } as unknown as MediaTrackConstraints
  })
  const video = document.createElement('video')
  video.srcObject = stream
  video.muted = true
  await video.play()
  return video
}
const stop = (video: HTMLVideoElement): void =>
  (video.srcObject as MediaStream | null)?.getTracks().forEach((t) => t.stop())

export type Look =
  /** a stage is being played */
  | { what: 'match'; reading: Reading; row: Row }
  /** words that may be the title of a stage */
  | { what: 'title'; text: string }
  | { what: 'nothing' }

export interface Eyes {
  findGame: () => Promise<string[]>
  faces: () => Promise<Face[]>
  readText: (picture: Grey) => Promise<string>
}

/**
 * Looks at the window of the game twice a second and tells what is there. Nothing is kept. `onGame`: whether the window
 * is there. `onLook` answers true when a stage is about to begin. Returns what ends it.
 */
export function readGame(
  eyes: Eyes,
  onLook: (look: Look) => boolean,
  onGame: (there: boolean) => void
): () => void {
  let ended = false
  let video: HTMLVideoElement | null = null
  let timer: ReturnType<typeof setTimeout>
  let steady = createSteady()
  let faces: Face[] | null = null
  let team = new Set<string>()
  let count = CARDS.most
  let turns = 0
  let lastKills = 0

  const search = async (): Promise<void> => {
    const found = await Promise.allSettled((await eyes.findGame()).slice(0, 3).map(watch))
    const videos = found.flatMap((f) => (f.status === 'fulfilled' ? [f.value] : []))
    for (const f of found) if (f.status === 'rejected') console.error('window not read', f.reason)
    // the launcher has the same title and a smaller window
    videos.sort((a, b) => b.videoWidth * b.videoHeight - a.videoWidth * a.videoHeight)
    videos.slice(ended ? 0 : 1).forEach(stop)
    video = ended ? null : (videos[0] ?? null)
    steady = createSteady()
    if (!ended) onGame(video !== null)
  }

  const forget = (): void => {
    team = new Set()
    count = CARDS.most
    lastKills = 0
  }
  const cards = (from: HTMLVideoElement): Row => {
    if (!faces) return []
    const everybody = turns % NOW_AND_THEN === 0
    let row = rowOf(from, count, faces, team, everybody)
    const named = (r: Row): number => r.filter(Boolean).length
    // more cards than fit are drawn smaller: how many there are is found by trying
    if (everybody && named(row) < 2)
      for (let n = CARDS.most; n <= MOST_CARDS; n++) {
        const other = n === count ? row : rowOf(from, n, faces, team, true)
        if (named(other) > Math.max(1, named(row))) [row, count] = [other, n]
      }
    for (const c of row) if (c) team.add(c.id)
    return row
  }

  const turn = async (): Promise<void> => {
    turns++
    if (video && (video.srcObject as MediaStream).active) {
      const seen = readKills(greyOf(video, KILLS, 'top'), KILLS.digit)
      if (seen) {
        // the stage was started again, or it is another one
        if (seen.kills < lastKills) forget()
        lastKills = seen.kills
        const dp = readPoints(greyOf(video, POINTS, 'corner'), POINTS.digit)
        const reading = steady({ kills: seen.kills, total: seen.total, dp })
        onLook({ what: 'match', reading, row: cards(video) })
      } else if (turns % NOW_AND_THEN === 0) {
        const picture = TITLES.map((t) => greyOf(video as HTMLVideoElement, t.box, t.from)).find(
          mayBeTitle
        )
        const text = picture ? await eyes.readText(picture) : ''
        if (!ended && onLook(text ? { what: 'title', text } : { what: 'nothing' })) forget()
      }
    } else await search()
  }
  const run = async (): Promise<void> => {
    await turn().catch((e) => console.error('the game could not be read', e))
    if (!ended) timer = setTimeout(() => void run(), video ? EVERY : LOOK_AGAIN)
  }
  eyes.faces().then(
    (all) => (faces = all),
    (e) => console.error('portraits not there', e)
  )
  void run()
  return () => {
    ended = true
    clearTimeout(timer)
    if (video) stop(video)
  }
}
