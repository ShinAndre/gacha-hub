import { parentPort, workerData } from 'node:worker_threads'
import type { StageIndex } from '../../../shared/guides'
import { parseStages, type StageFile } from './parse-stages'

export type Answer = { index: StageIndex }

// Worker thread: bytes of the files of the game in, stages out. See stages.ts.
const files = workerData as Partial<Record<StageFile, Uint8Array>>

const index = parseStages((file) => {
  const bytes = files[file]
  // each is decoded when its turn comes and let go afterwards: together they are over 100 MB of text
  delete files[file]
  return JSON.parse(new TextDecoder().decode(bytes))
})
parentPort?.postMessage({ index } satisfies Answer)
