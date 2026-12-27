import { parentPort, workerData } from 'node:worker_threads'
import type { GameId } from '../../../shared/types'
import { RANKERS } from './rankers'

// Worker thread: the files of a game in, its characters with a score out. See calculated.ts.
const { game, files } = workerData as { game: GameId; files: Uint8Array[] }
const texts = files.map((f) => new TextDecoder().decode(f))
const ranker = RANKERS[game]
if (!ranker) throw new Error(`no calculation for ${game}`)
parentPort?.postMessage(ranker(texts))
