import { askWorker } from '../../ask-worker'
import { fetchBuffer } from '../../http'
import type { StageIndex } from '../../../shared/guides'
import { StageIndexSchema } from '../../../shared/schemas'
import type { Provider } from '../types'
import { STAGE_FILES, type StageFile } from './parse-stages'
import type { Answer } from './stages.worker'

const BASE = 'https://raw.githubusercontent.com/ArknightsAssets/ArknightsGamedata/master/'
const FILE_TIMEOUT = 60_000

/** Keeps the levels of events that never came back, which the first one drops. */
const ARCHIVE =
  'https://raw.githubusercontent.com/Kengxxiao/ArknightsGameData/master/zh_CN/gamedata/levels/'

/** Where the level file of a stage may be, best first; `path` comes from the index. */
export function levelUrls(path: string): { url: string; standard?: true }[] {
  if (!/^[\w/[\]-]+$/.test(path)) throw new Error(`invalid level path: ${path}`)
  const current = `${BASE}en/gamedata/levels/`
  // the Story versions are not published
  const standard = path.replace('/level_easy_', '/level_main_').replace('_main_sub_', '_sub_')
  if (standard !== path) return [{ url: `${current}${standard}.json`, standard: true }]
  return [{ url: `${current}${path}.json` }, { url: `${ARCHIVE}${path}.json` }]
}

/** About 5 MB on the way, over 100 MB decoded: read in a worker thread, like the operators. */
async function fetchStages(): Promise<StageIndex> {
  const files: Partial<Record<StageFile, Buffer>> = {}
  for (const [name, path] of Object.entries(STAGE_FILES) as [StageFile, string][])
    files[name] = await fetchBuffer(BASE + path, { timeoutMs: FILE_TIMEOUT, source: true })
  // Imported only here: outside the build (tests) the import would run the worker's code on this thread.
  const { default: createWorker } = await import('./stages.worker?nodeWorker')
  const worker = createWorker({
    workerData: files,
    transferList: Object.values(files).map((b) => b.buffer as ArrayBuffer)
  })
  return (await askWorker<Answer>(worker, 60_000)).index
}

export const akStages: Provider<StageIndex> = {
  id: 'ak.stages',
  game: 'ak',
  kind: 'stages',
  label: 'ArknightsGamedata (stages)',
  sourceUrl: `${BASE}${STAGE_FILES.stages}`,
  schema: StageIndexSchema,
  fetch: fetchStages
}
