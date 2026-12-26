import type { Worker } from 'node:worker_threads'
import type { Grey } from '../shared/read-numbers'
import type { TextAnswer } from './read-text.worker'

export interface TextReader {
  /** The text of a picture; '' when it could not be read. */
  read: (picture: Grey) => Promise<string>
  close: () => void
}

/** Reads text in a thread of its own, which starts at the first picture. */
export function createReader(start: () => Promise<Worker>): TextReader {
  let worker: Promise<Worker> | null = null
  let closed = false
  /** one for each picture sent, in order */
  let waiting: ((text: string) => void)[] = []
  const giveUp = (e: unknown): void => {
    if (!closed) console.error('text not read', e)
    worker = null
    for (const answer of waiting.splice(0)) answer('')
  }
  const get = (): Promise<Worker> => {
    worker ??= start().then((w) => {
      w.on('message', (a: TextAnswer) => {
        if ('failed' in a) console.error('text not read', a.failed)
        waiting.shift()?.('text' in a ? a.text : '')
      })
      w.on('error', giveUp)
      w.on('exit', giveUp)
      return w
    })
    return worker
  }
  return {
    read: async (picture) => {
      if (closed) return ''
      try {
        const w = await get()
        return await new Promise<string>((answer) => {
          waiting.push(answer)
          w.postMessage(picture)
        })
      } catch (e) {
        giveUp(e)
        return ''
      }
    },
    close: () => {
      closed = true
      void worker?.then((w) => w.terminate()).catch(() => undefined)
      for (const answer of waiting) answer('')
      waiting = []
    }
  }
}
