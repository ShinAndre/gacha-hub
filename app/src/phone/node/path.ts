// node:path for the Android app: absolute paths with slashes.
export function join(...parts: string[]): string {
  const out: string[] = []
  for (const part of parts.join('/').split('/')) {
    if (part === '..') out.pop()
    else if (part && part !== '.') out.push(part)
  }
  return `${parts[0]?.startsWith('/') ? '/' : ''}${out.join('/')}`
}
export const basename = (path: string): string => path.slice(path.lastIndexOf('/') + 1)
export const dirname = (path: string): string => path.slice(0, path.lastIndexOf('/')) || '/'
export const isAbsolute = (path: string): boolean => path.startsWith('/')
