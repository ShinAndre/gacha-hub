import { parentPort, workerData } from 'node:worker_threads'
import type { Character } from '../../../shared/types'
import { parseAkCharacters } from './parse-characters'

/** An error loses its class between threads, so text that is no JSON is an answer of its own. */
export type Answer = { characters: Character[] } | { invalidJson: true }

// Worker thread: bytes of character_table.json in, operators out. See characters.ts.
function answer(bytes: Uint8Array): Answer {
  let table: unknown
  try {
    table = JSON.parse(new TextDecoder().decode(bytes))
  } catch {
    return { invalidJson: true }
  }
  return { characters: parseAkCharacters(table) }
}

parentPort?.postMessage(answer(workerData as Uint8Array))
