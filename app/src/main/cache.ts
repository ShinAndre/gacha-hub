import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Cached } from '../shared/types'

const fileFor = (dir: string, id: string): string => join(dir, `${id}.json`)

export async function readCache<T>(dir: string, id: string): Promise<Cached<T> | null> {
  try {
    return JSON.parse(await readFile(fileFor(dir, id), 'utf8')) as Cached<T>
  } catch {
    return null
  }
}

export async function writeCache<T>(dir: string, c: Cached<T>): Promise<void> {
  await mkdir(dir, { recursive: true })
  const target = fileFor(dir, c.providerId)
  const tmp = `${target}.${process.pid}.${Date.now()}.tmp`
  await writeFile(tmp, JSON.stringify(c), 'utf8')
  await rename(tmp, target)
}
