import { randomUUID } from 'node:crypto'
import { mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

/** Windows, while another program has the file open. */
const IN_USE = ['EPERM', 'EACCES', 'EBUSY']
const codeOf = (e: unknown): string => (e as NodeJS.ErrnoException).code ?? ''

const READ_ATTEMPTS = 8
/** Tries again for about a second and a half while the file is in use, then throws. */
export async function whileInUse<T>(task: () => Promise<T>): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await task()
    } catch (e) {
      if (i === READ_ATTEMPTS || !IN_USE.includes(codeOf(e))) throw e
      await new Promise((done) => setTimeout(done, 50 * i))
    }
  }
}

const ATTEMPTS = 5
/** ENOENT: "Clear cache" removed the folder between two steps. */
const PASSING = ['ENOENT', ...IN_USE]

/** Writes next to the target, then renames: readers see the old file or the new one, never half of it. */
export async function writeFileAtomic(path: string, data: string | Buffer): Promise<void> {
  const tmp = `${path}.${randomUUID()}.tmp`
  for (let i = 1; ; i++) {
    try {
      await mkdir(dirname(path), { recursive: true })
      await writeFile(tmp, data)
      return await rename(tmp, path)
    } catch (e) {
      await rm(tmp, { force: true }).catch(() => undefined)
      if (i === ATTEMPTS || !PASSING.includes(codeOf(e))) throw e
      await new Promise((done) => setTimeout(done, 20 * i))
    }
  }
}
