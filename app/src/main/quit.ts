/** Longest wait: the app must close even if the disk does not answer. */
const LIMIT = 2000
/** Time for a message the closing window has just sent to get here. */
const GRACE = 100

/** `will-quit` handler that lets pending work finish, then quits. Bounded, and errors do not stop it. */
export function holdQuit(
  pending: () => Promise<unknown>,
  quit: () => void
): (event: { preventDefault: () => void }) => void {
  let state: 'open' | 'waiting' | 'done' = 'open'
  const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
  const finish = (): void => {
    state = 'done'
    quit()
  }
  return (event) => {
    if (state === 'done') return
    event.preventDefault()
    if (state === 'waiting') return
    state = 'waiting'
    void Promise.race([wait(GRACE).then(pending), wait(LIMIT)]).then(finish, finish)
  }
}
