import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'

// one per run, so that two can go on together; the folders the tests write stay beside the project, not on the disk of the system
const temp = resolve(import.meta.dirname, '../.tmp/tests', String(process.pid))

export default defineConfig({
  test: {
    // the whole suite keeps the computer busy: files and first imports may take seconds
    testTimeout: 20_000,
    include: ['tests/**/*.test.{ts,tsx}'],
    environment: 'node',
    globalSetup: './tests/temp-folder.ts',
    setupFiles: './tests/no-disk-wait.ts',
    env: { TEMP: temp, TMP: temp, TMPDIR: temp }
  }
})
