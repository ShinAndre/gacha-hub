import { app, nativeImage } from 'electron'
import { join } from 'node:path'
import language from '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz?asset'
import type { Character } from '../shared/types'
import type { Backend } from './backend'
import facesFile from './data/ak-faces.json.gz?asset'
import type { OverlayDeps } from './overlay'
import { createFaces } from './faces'
import { createReader } from './text-reader'

/** What the overlay needs to understand the pictures of the game. */
export function gameEyes(
  backend: Backend
): Pick<OverlayDeps, 'isAutomatic' | 'getFaces' | 'openTextReader'> {
  let faces: ReturnType<typeof createFaces> | null = null
  const getFaces = (): ReturnType<typeof createFaces> =>
    (faces ??= createFaces({
      shipped: facesFile,
      file: join(app.getPath('userData'), 'data', 'ak.faces.json'),
      getText: async (url) => (await import('./http')).fetchText(url, { source: true }),
      getPicture: async (url) => (await import('./http')).fetchBuffer(url, { source: true }),
      decode: (bytes) => {
        const image = nativeImage.createFromBuffer(bytes)
        if (image.isEmpty()) return null
        const px = image.toBitmap()
        // it comes as blue, green, red
        for (let i = 0; i < px.length; i += 4) [px[i], px[i + 2]] = [px[i + 2], px[i]]
        const { width: w, height: h } = image.getSize()
        return { w, h, px }
      },
      known: async () => {
        const sources = await (await backend.get()).getSources()
        const own = sources.find((s) => s.state.providerId === 'ak.characters')?.data
        return new Set(((own as Character[] | null) ?? []).map((c) => c.id))
      }
    }))
  return {
    isAutomatic: async () => (await (await backend.get()).getSettings()).akLive !== false,
    getFaces: async () => {
      // new outfits are there from the next time it is asked
      void getFaces()
        .refresh()
        .catch((e) => console.error('new portraits not read', e))
      return getFaces().get()
    },
    openTextReader: () =>
      createReader(async () => {
        const { default: createWorker } = await import('./read-text.worker?nodeWorker')
        return createWorker({ workerData: language })
      })
  }
}
