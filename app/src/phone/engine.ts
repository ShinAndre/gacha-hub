// The worker of the Android app: what the main process is on Windows.
import { createHandlers, type Handlers } from '../main/ipc'
import { backgroundOf } from '../shared/theme-background'
import { connectNative, native } from './native'
import { throughNative } from './net'
import { PhoneBuffer } from './node/buffer'
import type { FromEngine, ToEngine } from './protocol'

globalThis.Buffer = PhoneBuffer as unknown as typeof Buffer
globalThis.fetch = throughNative(globalThis.fetch.bind(globalThis))
// a stream can be read with "for await" only from Chromium 124
ReadableStream.prototype[Symbol.asyncIterator] ??= async function* (this: ReadableStream) {
  const reader = this.getReader()
  try {
    for (let r = await reader.read(); !r.done; r = await reader.read()) yield r.value
  } finally {
    await reader.cancel().catch(() => undefined)
  }
} as never

/** How often the age of the data is looked at. */
const AGE_CHECK = 10 * 60_000

const tell = (message: FromEngine): void => self.postMessage(message)

let begin = (): void => undefined
const begun = new Promise<void>((done) => (begin = done))

function start(port: MessagePort): Handlers {
  connectNative(port)
  const page = {
    isDestroyed: () => false,
    webContents: {
      send: (channel: string, ...values: unknown[]) => tell({ channel, values })
    }
  }
  const colour = (settings: Parameters<typeof backgroundOf>[0]): void =>
    void begun.then(() => native('background', backgroundOf(settings)))
  const handlers = createHandlers(
    {
      userData: '/hub',
      getWindow: () => page as never,
      prefetch: false,
      defaultMusicDir: '',
      pickFolder: () => native('pickFolder'),
      saveFile: (name, text) => native('saveFile', name, text),
      openFile: () => native('openFile'),
      onTheme: colour
    },
    (url) => native('openExternal', url)
  )
  // the animation at the start is dark, whatever the theme
  void handlers.getSettings().then(colour, () => undefined)
  void handlers.startupRefresh()
  setInterval(() => void handlers.refreshIfOld(), AGE_CHECK)
  return handlers
}

let handlers: Handlers | null = null
self.onmessage = async ({ data }: MessageEvent<ToEngine>) => {
  if ('port' in data) handlers = start(data.port)
  else if ('awake' in data) void handlers?.refreshIfOld(data.awake === 'online')
  else if ('begun' in data) begin()
  else if ('keepPlaying' in data) void native('keepPlaying', data.keepPlaying)
  else {
    const { id, name, args } = data
    try {
      const run = handlers?.[name] as ((...args: unknown[]) => Promise<unknown>) | undefined
      if (!run) throw new Error(`${name} is not there`)
      tell({ id, value: await run(...args) })
    } catch (e) {
      tell({ id, error: e instanceof Error ? e.message : String(e) })
    }
  }
}
