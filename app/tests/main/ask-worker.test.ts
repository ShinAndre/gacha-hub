import { Worker } from 'node:worker_threads'
import { describe, expect, it, vi } from 'vitest'
import { askWorker } from '../../src/main/ask-worker'

const worker = (code: string, data: unknown = null): Worker =>
  new Worker(code, { eval: true, workerData: data })
const REPLY = `const { parentPort, workerData } = require('node:worker_threads');`

describe('askWorker', () => {
  it('gives the answer of the worker and ends it', async () => {
    const w = worker(
      `${REPLY} parentPort.postMessage(workerData * 2); setInterval(() => {}, 1000)`,
      21
    )
    const ended = new Promise((r) => w.once('exit', r))
    expect(await askWorker(w)).toBe(42)
    await ended
  })
  it('fails with the error the worker throws', async () => {
    await expect(askWorker(worker(`throw new Error('299 operators')`))).rejects.toThrow(
      '299 operators'
    )
  })
  it('gives up on a worker that never answers, and ends it', async () => {
    const w = worker(`setInterval(() => {}, 1000)`)
    const ended = new Promise((r) => w.once('exit', r))
    await expect(askWorker(w, 50)).rejects.toThrow(/no answer from the worker after 50 ms/)
    await ended
  })
  it('leaves no timer behind', async () => {
    const clear = vi.spyOn(globalThis, 'clearTimeout')
    await askWorker(worker(`${REPLY} parentPort.postMessage(1)`), 12_345)
    expect(clear).toHaveBeenCalled()
    clear.mockRestore()
  })
  it('fails when the worker ends without an answer', async () => {
    await expect(askWorker(worker(`process.exit(3)`))).rejects.toThrow(/without an answer/)
  })
})
