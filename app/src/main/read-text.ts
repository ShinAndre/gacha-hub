import createCore from 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js'
import type { Grey } from '../shared/read-numbers'

/** The parts of Tesseract that are used here: the package has no types. */
interface Core {
  FS: { writeFile: (path: string, data: Uint8Array) => void }
  TessBaseAPI: new () => {
    Init: (path: string | null, language: string, engine: number) => number
    SetVariable: (name: string, value: string) => boolean
    SetImageFile: (rotation: number, angle: number) => number
    Recognize: (monitor: null) => number
    GetUTF8Text: () => string
  }
}

const LSTM = 1
const ONE_BLOCK = '6'

/** A plain picture format: a line of sizes, then the pixels. */
function pgm({ w, h, px }: Grey): Uint8Array {
  const head = new TextEncoder().encode(`P5\n${w} ${h}\n255\n`)
  const file = new Uint8Array(head.length + px.length)
  file.set(head)
  file.set(px, head.length)
  return file
}

/** Reads English text from a picture, a line for each line. `language`: the data of the reader, not compressed. */
export async function createTextReader(language: Uint8Array): Promise<(picture: Grey) => string> {
  const core = (await createCore()) as Core
  core.FS.writeFile('./eng.traineddata', language)
  const api = new core.TessBaseAPI()
  if (api.Init(null, 'eng', LSTM) !== 0) throw new Error('the text reader did not start')
  api.SetVariable('tessedit_pageseg_mode', ONE_BLOCK)
  return (picture) => {
    core.FS.writeFile('/input', pgm(picture))
    if (api.SetImageFile(1, 0) === 1) throw new Error('the picture could not be read')
    api.Recognize(null)
    return api.GetUTF8Text().trim()
  }
}
