// The pages and the engine of the Android app, for the assets of the APK (scripts/build-apk.ts).
import { dirname, resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

const phone = resolve('src/phone')
const main = resolve('src/main').replaceAll('\\', '/')

const NODE: Record<string, string> = {
  'node:fs/promises': 'fs-promises',
  'node:fs': 'fs',
  'node:path': 'path',
  'node:crypto': 'crypto',
  'node:async_hooks': 'async-hooks',
  'node:worker_threads': 'worker-threads',
  electron: 'electron'
}
/** Files of the Windows app that are about Windows. */
const REPLACED = ['images', 'music', 'user-data']
const NODE_WORKER = '?nodeWorker'

/** What stands in for Node and for the files that need Windows. */
const standIns = (): Plugin => ({
  name: 'phone-stand-ins',
  enforce: 'pre',
  resolveId(source, importer = '') {
    if (NODE[source]) return resolve(phone, 'node', `${NODE[source]}.ts`)
    if (!importer.replaceAll('\\', '/').startsWith(main)) return null
    if (REPLACED.some((name) => source === `./${name}`))
      return resolve(phone, 'main', `${source.slice(2)}.ts`)
    if (source.endsWith(NODE_WORKER))
      return `${resolve(dirname(importer), source.slice(0, -NODE_WORKER.length))}.ts${NODE_WORKER}`
    return null
  },
  load(id) {
    if (!id.endsWith(NODE_WORKER)) return null
    const [file, make] = [id.slice(0, -NODE_WORKER.length), resolve(phone, 'node/make-worker.ts')]
    // inline: what a worker inside another one asks for does not pass through the app (shouldInterceptRequest)
    return `
      import Create from ${JSON.stringify(`${file}?worker&inline`)}
      import { makeWorker } from ${JSON.stringify(make)}
      export default makeWorker(() => new Create())`
  }
})

export default defineConfig({
  root: phone,
  plugins: [standIns(), react()],
  resolve: {
    // the same as in electron.vite.config.ts
    alias: { cheerio: resolve('node_modules/cheerio/dist/browser/index.js') }
  },
  worker: { format: 'es', plugins: () => [standIns()] },
  build: {
    outDir: resolve('out/phone'),
    emptyOutDir: true,
    target: 'chrome120',
    assetsInlineLimit: (file) => (/\.woff2?$/.test(file) ? false : undefined)
  }
})
