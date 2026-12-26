import type { Stage, StageIndex } from './guides'

/** Letters and digits only. The reader takes O for 0 and I or l for 1, and the other way round. */
const plain = (s: string): string =>
  s
    .toUpperCase()
    .normalize('NFD')
    .replace(/[^A-Z0-9]/g, '')
const looksOf = (s: string): string => plain(s).replace(/O/g, '0').replace(/[IL]/g, '1')

/** Letters to change to make one text the other. */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    row = next
  }
  return row[b.length]
}

/**
 * The stages whose title is in a text read from the screen: code over name. More than one when they are called the same,
 * as those of Story and Standard are. None when nothing is sure.
 */
export function findStages(text: string, index: StageIndex): Stage[] {
  const lines = text.split('\n').map(looksOf).filter(Boolean)
  if (lines.length === 0) return []
  const rated = index.groups
    .flatMap((g) => g.stages)
    .flatMap((stage) => {
      const [code, name] = [looksOf(stage.code), looksOf(stage.name)]
      if (!code) return []
      // other words may be read before the code, never after it
      const coded = lines.some((l) => l.endsWith(code) || distance(l, code) === 0)
      const off = name.length >= 4 ? Math.min(...lines.map((l) => distance(l, name))) : Infinity
      const named = off <= Math.floor(name.length / 6)
      if (!named && !(coded && lines.includes(code))) return []
      return [{ stage, rate: (coded ? 2 : 0) + (named ? 3 - off / name.length : 0), code }]
    })
  const best = Math.max(...rated.map((r) => r.rate))
  const found = rated.filter((r) => r.rate === best)
  // a name alone is enough only when a single code has it
  const sure = best >= 4 || new Set(found.map((r) => r.code)).size === 1
  return sure ? found.map((r) => r.stage) : []
}
