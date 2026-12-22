import { randomUUID } from 'node:crypto'
import { mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

const ATTEMPTS = 5
/** ENOENT: "Clear cache" removed the folder between two steps. The others: Windows, while the file is in use. */
const PASSING = ['ENOENT', 'EPERM', 'EACCES', 'EBUSY']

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
      if (i === ATTEMPTS || !PASSING.includes((e as NodeJS.ErrnoException).code ?? '')) throw e
      await new Promise((done) => setTimeout(done, 20 * i))
    }
  }
}
