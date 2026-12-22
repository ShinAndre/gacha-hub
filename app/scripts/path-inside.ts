import { isAbsolute, join, relative, sep } from 'node:path'

/** Path of `rel` in the folder `root`; throws when it leads anywhere else, sibling folders included. */
export function pathInside(root: string, rel: string): string {
  const target = join(root, rel)
  const way = relative(root, target)
  if (!way || way === '..' || way.startsWith(`..${sep}`) || isAbsolute(way))
    throw new Error(`path outside ${root}`)
  return target
}
