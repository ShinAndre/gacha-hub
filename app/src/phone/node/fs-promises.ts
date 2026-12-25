// The parts of node:fs/promises the sources and the settings use, on the files of the Android app.
import { native, OURS } from '../native'
import { PhoneBuffer } from './buffer'

const failed = (code: string, path: string): Error =>
  Object.assign(new Error(`${code}: ${path}`), { code })

export async function readFile(path: string, encoding?: string): Promise<string | Buffer> {
  const res = await fetch(`/_file?path=${encodeURIComponent(path)}`, { headers: OURS })
  if (res.status === 404) throw failed('ENOENT', path)
  if (!res.ok) throw failed('EIO', path)
  if (encoding) return res.text()
  return new PhoneBuffer(await res.arrayBuffer()) as unknown as Buffer
}
export const writeFile = (path: string, data: string): Promise<void> => native('write', path, data)
export const rename = (from: string, to: string): Promise<void> => native('rename', from, to)
export const copyFile = (from: string, to: string): Promise<void> => native('copy', from, to)
export const rm = (path: string): Promise<void> => native('remove', path)
export const mkdir = (path: string): Promise<void> => native('mkdir', path)
export const readdir = (path: string): Promise<string[]> => native('list', path)
export const stat = (path: string): ReturnType<typeof native<'stat'>> => native('stat', path)

/** Only for writing a file and having it on the disk, which `write` always does. */
export async function open(path: string): Promise<{
  writeFile: (data: string) => Promise<void>
  sync: () => Promise<void>
  close: () => Promise<void>
}> {
  const nothing = async (): Promise<void> => undefined
  return { writeFile: (data) => writeFile(path, data), sync: nothing, close: nothing }
}
