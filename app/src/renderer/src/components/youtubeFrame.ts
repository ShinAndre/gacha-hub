// Talks to YouTube's embedded player with the same messages its IFrame API uses, so that no remote script runs
// in this window (it has window.hub). Only messages from that frame and from that origin are read.

import type { Playlist } from '../../../shared/music'

export const YOUTUBE_ORIGIN = 'https://www.youtube-nocookie.com'

export function embedUrl({ playlistId, videos }: Pick<Playlist, 'playlistId' | 'videos'>): string {
  // Playback starts through a command, once the volume is set.
  const q = new URLSearchParams({
    ...(videos ? { playlist: videos.join(',') } : { list: playlistId }),
    enablejsapi: '1',
    playsinline: '1'
  })
  return `${YOUTUBE_ORIGIN}/embed/${videos?.[0] ?? 'videoseries'}?${q}`
}

export interface VideoInfo {
  time?: number
  duration?: number
  title?: string
  /** position in the playlist and the ids of its videos */
  index?: number
  ids?: string[]
}

export type FrameEvent =
  | { type: 'ready' }
  | { type: 'state'; state: number }
  | { type: 'error'; code: number }
  | { type: 'info'; info: VideoInfo }

/** https://developers.google.com/youtube/iframe_api_reference#Playback_status */
export const STATE = { ended: 0, playing: 1, paused: 2, buffering: 3 } as const

const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : undefined
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

export function parseMessage(data: unknown): FrameEvent | null {
  if (typeof data !== 'string') return null
  let m: unknown
  try {
    m = JSON.parse(data)
  } catch {
    return null
  }
  if (!isRecord(m)) return null
  switch (m.event) {
    case 'onReady':
    case 'alreadyInitialized':
      return { type: 'ready' }
    case 'onStateChange':
      return num(m.info) === undefined ? null : { type: 'state', state: m.info as number }
    case 'onError':
      return { type: 'error', code: num(m.info) ?? 0 }
    case 'initialDelivery':
    case 'infoDelivery': {
      if (!isRecord(m.info)) return null
      const { currentTime, duration, playlist, playlistIndex, videoData } = m.info
      const title =
        isRecord(videoData) && typeof videoData.title === 'string' ? videoData.title : ''
      return {
        type: 'info',
        info: {
          time: num(currentTime),
          duration: num(duration),
          title: title || undefined,
          index: num(playlistIndex),
          ids: Array.isArray(playlist) ? playlist.map(String) : undefined
        }
      }
    }
    default:
      return null
  }
}

function post(frame: HTMLIFrameElement, message: object): void {
  frame.contentWindow?.postMessage(
    JSON.stringify({ ...message, id: 1, channel: 'widget' }),
    YOUTUBE_ORIGIN
  )
}

export function command(frame: HTMLIFrameElement | null, func: string, ...args: unknown[]): void {
  if (frame) post(frame, { event: 'command', func, args })
}

/** Subscribes to the player in `frame`; returns the function that stops. */
export function connect(frame: HTMLIFrameElement, onEvent: (e: FrameEvent) => void): () => void {
  let timer: ReturnType<typeof setInterval> | undefined
  const hello = (): void => {
    post(frame, { event: 'listening' })
    for (const name of ['onReady', 'onStateChange', 'onError'])
      command(frame, 'addEventListener', name)
  }
  const onLoad = (): void => {
    clearInterval(timer)
    hello()
    timer = setInterval(hello, 300)
  }
  const onMessage = (e: MessageEvent): void => {
    if (e.origin !== YOUTUBE_ORIGIN || !e.source || e.source !== frame.contentWindow) return
    const event = parseMessage(e.data)
    if (!event) return
    if (event.type === 'ready') clearInterval(timer)
    onEvent(event)
  }
  frame.addEventListener('load', onLoad)
  window.addEventListener('message', onMessage)
  return () => {
    clearInterval(timer)
    frame.removeEventListener('load', onLoad)
    window.removeEventListener('message', onMessage)
  }
}
