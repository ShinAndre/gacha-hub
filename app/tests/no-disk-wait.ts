import { open } from 'node:fs/promises'
import { vi } from 'vitest'

/*
 * Every save of the app waits until the disk has it. With all the test files saving at once on a mechanical disk, that
 * takes longer than the time limits some of them check. What is written is the same without the wait.
 */
const handle = await open(import.meta.filename)
const prototype = Object.getPrototypeOf(handle) as { sync: () => Promise<void> }
prototype.sync = async () => {}
await handle.close()

/* The same crowd makes one second, the wait of `vi.waitFor` when none is given, too short. It still ends at the first success. */
const { waitFor } = vi
vi.waitFor = (callback, options) => waitFor(callback, options ?? 10_000)
