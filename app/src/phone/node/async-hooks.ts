/**
 * There is nothing like it in a browser. The settings use it to tell operations started inside another one, and none is
 * in the Android app (settings.ts writes straight to the disk from its queue).
 */
export class AsyncLocalStorage<T> {
  getStore(): T | undefined {
    return undefined
  }
  run<R>(_store: T, task: () => R): R {
    return task()
  }
}
