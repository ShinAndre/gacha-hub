import { resolve } from 'path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  main: {
    resolve: {
      // The build of cheerio without its downloading functions: `load` is the same, and undici stays out.
      alias: { cheerio: resolve('node_modules/cheerio/dist/browser/index.js') }
    },
    build: {
      minify: true,
      // Packages go into the bundle: as hundreds of small files, each checked by the antivirus the first
      // time it is opened, they held the start for 1.5 s.
      externalizeDeps: { exclude: ['@electron-toolkit/utils', 'cheerio', 'zod'] }
    }
  },
  preload: {},
  renderer: {
    build: {
      // Small files end up inside the styles, but the content security policy only allows fonts that are files.
      assetsInlineLimit: (file) => (/\.woff2?$/.test(file) ? false : undefined)
    },
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer/src')
      }
    },
    plugins: [react()]
  }
})
