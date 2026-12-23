import { parentPort, workerData } from 'node:worker_threads'
import { parseAkCharacters } from './parse-characters'

// Worker thread: bytes of character_table.json in, operators out. See characters.ts.
const table: unknown = JSON.parse(new TextDecoder().decode(workerData as Uint8Array))
parentPort?.postMessage(parseAkCharacters(table))
