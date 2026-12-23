import type { Worker } from 'node:worker_threads'

const TIMEOUT = 30_000

/**
 * First message of a worker thread, which ends there. Rejects when the worker throws, ends without a message or
 * does not answer in time.
 */
export async function askWorker<T>(worker: Worker, timeoutMs = TIMEOUT): Promise<T> {
  let timer: NodeJS.Timeout | undefined
  try {
    return await new Promise<T>((resolve, reject) => {
      worker.once('message', resolve)
      worker.once('error', reject)
      worker.once('exit', (code) =>
        reject(new Error(`worker ended without an answer (code ${code})`))
      )
      timer = setTimeout(
        () => reject(new Error(`no answer from the worker after ${timeoutMs} ms`)),
        timeoutMs
      )
    })
  } finally {
    clearTimeout(timer)
    void worker.terminate()
  }
}
