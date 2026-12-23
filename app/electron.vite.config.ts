import { resolve } from 'path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  main: {},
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
