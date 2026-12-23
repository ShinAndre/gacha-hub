import { askWorker } from '../../ask-worker'
import { fetchBuffer, HttpError } from '../../http'
import { CharacterListSchema } from '../../../shared/schemas'
import type { Character } from '../../../shared/types'
import type { Provider } from '../types'
import type { Answer } from './characters.worker'

/** Every unit of the global version: over 20 MB of JSON, less than 1 MB on the way. */
const TABLE_URL =
  'https://raw.githubusercontent.com/ArknightsAssets/ArknightsGamedata/master/en/gamedata/excel/character_table.json'
const TABLE_TIMEOUT = 60_000

/** The file is decoded and read in a worker thread: doing it here would hold up the window. */
async function fetchCharacters(): Promise<Character[]> {
  const bytes = await fetchBuffer(TABLE_URL, { timeoutMs: TABLE_TIMEOUT, source: true })
  // Imported only here: outside the build (tests) the import would run the worker's code on this thread.
  const { default: createWorker } = await import('./characters.worker?nodeWorker')
  const worker = createWorker({ workerData: bytes, transferList: [bytes.buffer as ArrayBuffer] })
  const answer = await askWorker<Answer>(worker)
  if ('invalidJson' in answer) throw new HttpError(`invalid JSON from ${TABLE_URL}`, TABLE_URL, 200)
  return answer.characters
}

export const akCharacters: Provider<Character[]> = {
  id: 'ak.characters',
  game: 'ak',
  kind: 'characters',
  label: 'ArknightsGamedata',
  sourceUrl: TABLE_URL,
  schema: CharacterListSchema,
  fetch: fetchCharacters
}
