import { readFileSync } from 'node:fs'
import { parentPort, workerData } from 'node:worker_threads'
import { gunzipSync } from 'node:zlib'
import type { Grey } from '../shared/read-numbers'
import { createTextReader } from './read-text'

export type TextAnswer = { text: string } | { failed: string }

// Worker thread: pictures in, their text out, one at a time and in order. `workerData`: the file of the language.
const reader = createTextReader(new Uint8Array(gunzipSync(readFileSync(workerData as string))))
parentPort?.on('message', (picture: Grey) => {
  void reader
    .then((read): TextAnswer => ({ text: read(picture) }))
    .catch((e): TextAnswer => ({ failed: String(e) }))
    .then((answer) => parentPort?.postMessage(answer))
})
