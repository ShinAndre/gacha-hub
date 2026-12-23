import { Worker } from 'node:worker_threads'
import { describe, expect, it } from 'vitest'
import { askWorker } from '../../src/main/ask-worker'

const worker = (code: string, data: unknown = null): Worker => new Worker(code, { eval: true, workerData: data })
const REPLY = `const { parentPort, workerData } = require('node:worker_threads');`

describe('askWorker', () => {
  it('gives the answer of the worker and ends it', async () => {
    const w = worker(`${REPLY} parentPort.postMessage(workerData * 2); setInterval(() => {}, 1000)`, 21)
    const ended = new Promise((r) => w.once('exit', r))
    expect(await askWorker(w)).toBe(42)
    await ended
  })
  it('fails with the error the worker throws', async () => {
    await expect(askWorker(worker(`throw new Error('299 operators')`))).rejects.toThrow('299 operators')
  })
  it('fails when the worker ends without an answer', async () => {
    await expect(askWorker(worker(`process.exit(3)`))).rejects.toThrow(/without an answer/)
  })
})
