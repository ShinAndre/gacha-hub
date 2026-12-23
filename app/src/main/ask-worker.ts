import type { Worker } from 'node:worker_threads'

/** First message of a worker thread, which ends there. Rejects when the worker throws or ends without a message. */
export async function askWorker<T>(worker: Worker): Promise<T> {
  try {
    return await new Promise<T>((resolve, reject) => {
      worker.once('message', resolve)
      worker.once('error', reject)
      worker.once('exit', (code) => reject(new Error(`worker ended without an answer (code ${code})`)))
    })
  } finally {
    void worker.terminate()
  }
}
