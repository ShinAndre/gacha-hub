import { createSteady, type Reading } from '../../shared/live-help'
import { readKills, readPoints, type Grey } from '../../shared/read-numbers'

/** Where the numbers are when the game is 1920x1080, and how tall their digits. */
export const KILLS = { x: 816, y: 20, w: 124, h: 42, digit: 22 }
export const POINTS = { x: 1808, y: 775, w: 100, h: 63, digit: 44 }

const TITLE_BAR = 60
const EVERY = 500
const LOOK_AGAIN = 5000

type Box = { x: number; y: number; w: number; h: number }

/** The same places in a picture of another size: the counters hold to the top centre and to the bottom right corner. */
export function placeIn(box: Box, from: 'top' | 'corner', width: number, height: number): Box {
  // a window that is not full screen comes with its title bar on top of a 16:9 picture
  const extra = height - (width * 9) / 16
  const bar = extra > 0 && extra <= TITLE_BAR ? extra : 0
  const scale = Math.min(width / 1920, (height - bar) / 1080)
  return {
    x: from === 'top' ? width / 2 + (box.x - 960) * scale : width - (1920 - box.x) * scale,
    y: from === 'top' ? bar + box.y * scale : height - (1080 - box.y) * scale,
    w: box.w * scale,
    h: box.h * scale
  }
}

/** Always drawn as large as it is at 1920x1080, the size the digits are known at. */
function look(video: HTMLVideoElement, box: Box, from: 'top' | 'corner'): Grey {
  const p = placeIn(box, from, video.videoWidth, video.videoHeight)
  const canvas = new OffscreenCanvas(box.w, box.h)
  const c = canvas.getContext('2d', { willReadFrequently: true })
  if (!c) return { w: 0, h: 0, px: new Uint8Array() }
  c.imageSmoothingQuality = 'high'
  c.drawImage(video, p.x, p.y, p.w, p.h, 0, 0, box.w, box.h)
  const { data } = c.getImageData(0, 0, box.w, box.h)
  const px = new Uint8Array(box.w * box.h)
  for (let i = 0; i < px.length; i++)
    px[i] = Math.min(data[4 * i], data[4 * i + 1], data[4 * i + 2])
  return { w: box.w, h: box.h, px }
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

/**
 * Looks at the window of the game and tells the numbers, twice a second. Nothing is kept. `onGame`: whether the window is
 * there. Returns what ends it.
 */
export function readGame(
  findGame: () => Promise<string[]>,
  onReading: (r: Reading) => void,
  onGame: (there: boolean) => void
): () => void {
  let ended = false
  let video: HTMLVideoElement | null = null
  let timer: ReturnType<typeof setTimeout>
  let steady = createSteady()

  const search = async (): Promise<void> => {
    const found = await Promise.allSettled((await findGame()).slice(0, 3).map(watch))
    const videos = found.flatMap((f) => (f.status === 'fulfilled' ? [f.value] : []))
    for (const f of found) if (f.status === 'rejected') console.error('window not read', f.reason)
    // the launcher has the same title and a smaller window
    videos.sort((a, b) => b.videoWidth * b.videoHeight - a.videoWidth * a.videoHeight)
    videos.slice(ended ? 0 : 1).forEach(stop)
    video = ended ? null : (videos[0] ?? null)
    steady = createSteady()
    if (!ended) onGame(video !== null)
  }
  const turn = async (): Promise<void> => {
    if (video && (video.srcObject as MediaStream).active) {
      const kills = readKills(look(video, KILLS, 'top'), KILLS.digit)
      onReading(
        steady({
          kills: kills?.kills ?? null,
          total: kills?.total ?? null,
          dp: readPoints(look(video, POINTS, 'corner'), POINTS.digit)
        })
      )
    } else await search().catch((e) => console.error('game not found', e))
    if (!ended) timer = setTimeout(() => void turn(), video ? EVERY : LOOK_AGAIN)
  }
  void turn()
  return () => {
    ended = true
    clearTimeout(timer)
    if (video) stop(video)
  }
}
