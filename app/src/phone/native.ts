/** What the Android side does for the worker (Calls.java). */
export interface NativeCalls {
  write: (path: string, text: string) => void
  copy: (from: string, to: string) => void
  rename: (from: string, to: string) => void
  remove: (path: string) => void
  mkdir: (path: string) => void
  list: (path: string) => string[]
  stat: (path: string) => { mtimeMs: number; size: number; file: boolean }
  /** colour behind the bars of the system */
  background: (colour: string) => void
  openExternal: (url: string) => void
  /** name of the folder, null when cancelled */
  pickFolder: () => string | null
  /** audio files of a subfolder; null when the folder cannot be read any more */
  tracks: (game: string) => string[] | null
  makeFolders: (names: string[]) => void
  saveFile: (name: string, text: string) => boolean
  openFile: () => string | null
  /** music that goes on with the app in the background; null when it stops */
  keepPlaying: (title: string | null) => void
}

type Reply = { id: number; value?: unknown; error?: string; code?: string }

let port: MessagePort | null = null
let last = 0
const waiting = new Map<number, { done: (v: never) => void; fail: (e: Error) => void }>()

export function connectNative(to: MessagePort): void {
  port = to
  port.onmessage = ({ data }: MessageEvent<string>) => {
    const { id, value, error, code } = JSON.parse(data) as Reply
    const asked = waiting.get(id)
    waiting.delete(id)
    if (error === undefined) asked?.done(value as never)
    else asked?.fail(Object.assign(new Error(error), code ? { code } : {}))
  }
}

export function native<K extends keyof NativeCalls>(
  name: K,
  ...args: Parameters<NativeCalls[K]>
): Promise<ReturnType<NativeCalls[K]>> {
  return new Promise((done, fail) => {
    if (!port) return fail(new Error('the Android side is not connected'))
    const id = ++last
    waiting.set(id, { done, fail })
    port.postMessage(JSON.stringify({ id, name, args }))
  })
}

/** Asked for by the requests that only our own code may make: a frame of another site cannot send it. */
export const OURS = { 'X-Hub': '1' }
