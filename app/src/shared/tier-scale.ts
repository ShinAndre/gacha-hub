import type { GameId, TierList } from './types'
import { GAME_DATA } from './game-data'

export interface ScaleNotes {
  /** which labels of the two sources differ in level, null when none does */
  line: string | null
  /** for the two labels of a character: why the difference is not the one the letters suggest */
  why: (a: string, b: string) => string | undefined
}

type Scale = [label: string, level: number][]

const scaleOf = (game: GameId, source: string): Scale => {
  const { scales } = GAME_DATA[game]
  return Object.entries(Object.hasOwn(scales, source) ? scales[source] : {}).sort(
    (p, q) => q[1] - p[1]
  )
}

const possessive = (name: string): string => (name.endsWith('s') ? `${name}'` : `${name}'s`)

/** Labels of `other` for the same level or, without one, those less than a level away. */
function equals(level: number, other: Scale): string[] {
  const same = other.filter(([, l]) => l === level)
  return (same.length > 0 ? same : other.filter(([, l]) => Math.abs(l - level) < 1)).map(
    ([label]) => label
  )
}

/** Place of a label among those of `other`; `whose` stands before the first of them ("PocketGamer's "). */
function placeOf(level: number, other: Scale, whose: string): string {
  const same = equals(level, other)
  if (same.length > 0) return whose + same.join(' or ')
  const above = other.filter(([, l]) => l > level).at(-1)
  const below = other.find(([, l]) => l < level)
  if (above && below) return `between ${whose}${above[0]} and ${below[0]}`
  return above ? `lower than ${whose}${above[0]}` : `higher than ${whose}${below?.[0]}`
}

/**
 * What the common scale of a game (GAME_DATA.scales) does with the labels of two sources, in words. A source is
 * called stricter when each letter that both use is worth a level or more above the same letter of the other.
 */
export function scaleNotes(a: TierList, b: TierList): ScaleNotes {
  const game = a.game ?? 'hsr'
  const scales = [scaleOf(game, a.source), scaleOf(game, b.source)]
  if (scales.some((s) => s.length === 0)) return { line: null, why: () => undefined }
  const levelIn = new Map(scales[0])
  const steps = scales[1].flatMap(([label, level]) =>
    levelIn.has(label) ? [level - levelIn.get(label)!] : []
  )
  const noLetterInCommon = steps.length === 0
  const strict = noLetterInCommon
    ? -1
    : steps.every((d) => d >= 1)
      ? 1
      : steps.every((d) => d <= -1)
        ? 0
        : -1

  // one source in the words of the other
  const told = strict === 0 ? 0 : 1
  const [scale, other] = [scales[told], scales[1 - told]]
  const [name, otherName] = told === 1 ? [b.source, a.source] : [a.source, b.source]
  const labels = new Set(other.map(([label]) => label))
  const lowest = other.at(-1)![1]
  const differing = scale.filter(([label, level]) => {
    const same = equals(level, other)
    if (same.length === 1 && same[0] === label) return false
    // a letter the other source does not have, below all of its own: nothing to explain
    return noLetterInCommon || same.length > 0 || labels.has(label) || level >= lowest
  })
  const place = ([, level]: Scale[number], i: number): string =>
    placeOf(level, other, i === 0 ? `${possessive(otherName)} ` : '')

  const sentences: string[] = []
  if (strict >= 0)
    sentences.push(
      `Gacha Hub treats ${name} as stricter: ${differing
        .map((d, i) => `its ${d[0]} ${i === 0 ? 'counts ' : ''}as ${place(d, i)}`)
        .join(', ')}.`
    )
  else if (differing.length > 0)
    sentences.push(
      `Gacha Hub counts ${differing
        .map((d, i) => `${i === 0 ? possessive(name) : 'its'} ${d[0]} as ${place(d, i)}`)
        .join(', ')}.`
    )
  // labels of the other source that no label of this one stands for
  const own = new Set(scale.map(([label]) => label))
  for (const [label, level] of other) {
    if (equals(level, scale).length > 0) continue
    if (!noLetterInCommon && !own.has(label) && level < scale.at(-1)![1]) continue
    const where = placeOf(level, scale, `${possessive(name)} `)
    sentences.push(
      sentences.length === 0
        ? `Gacha Hub counts ${possessive(otherName)} ${label} as ${where}.`
        : `${possessive(otherName)} ${label} counts as ${where}.`
    )
  }

  const reasons = new Map(
    differing.map(([label, level]) => [
      label,
      strict >= 0
        ? `${name} is stricter`
        : `${possessive(name)} ${label} counts as ${placeOf(level, other, '')}`
    ])
  )
  return { line: sentences.join(' ') || null, why: (p, q) => reasons.get(told === 1 ? q : p) }
}
