import type { Handlers } from '../main/ipc'

/** What the page tells the worker. */
export type ToEngine =
  | { port: MessagePort }
  | { id: number; name: keyof Handlers; args: unknown[] }
  /** the app is on screen again */
  | { awake: 'seen' | 'online' }
  | { keepPlaying: string | null }
  /** the animation at the start is over: the bars of the phone get the colour of the theme */
  | { begun: true }

/** What the worker tells the page. */
export type FromEngine =
  { id: number; value?: unknown; error?: string } | { channel: string; values: unknown[] }
