// node:worker_threads inside a worker of the page: what it works on is its first message.
export const workerData = await new Promise<unknown>((done) => {
  self.onmessage = (e: MessageEvent<unknown>) => done(e.data)
})
export const parentPort = { postMessage: (value: unknown): void => self.postMessage(value) }
