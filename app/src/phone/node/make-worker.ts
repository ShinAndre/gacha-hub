type Listener = (value: never) => void

/** A worker of the page with the few functions of a Node one that ask-worker.ts uses. */
export const makeWorker =
  (create: () => Worker) =>
  ({
    workerData,
    transferList = []
  }: {
    workerData: unknown
    transferList?: Transferable[]
  }): { once: (event: string, listener: Listener) => void; terminate: () => void } => {
    const worker = create()
    worker.postMessage(workerData, transferList)
    return {
      once: (event, listener) => {
        if (event === 'message')
          worker.addEventListener('message', (e) => listener(e.data as never), { once: true })
        if (event === 'error')
          worker.addEventListener(
            'error',
            (e) => listener(new Error(e.message || 'the worker stopped') as never),
            { once: true }
          )
      },
      terminate: () => worker.terminate()
    }
  }
