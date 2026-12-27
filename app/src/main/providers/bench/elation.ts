import type { BenchHit } from '../../../shared/bench'
import type { Gift } from './said'

/** What the count of Punchline and Certified Banger is in most fights; Evanescia and Yao Guang gather more of it. */
export const elationStart = (id: string): { punchline: number; banger: number } => ({
  punchline: 30,
  banger: { '1502': 90, '1505': 600 }[id] ?? 60
})

/** So much Elation from a stat that is high enough, and more for each point beyond. */
const beyond =
  (stat: 'spd' | 'def') =>
  ([min, first, each, more, last]: number[]): Gift[] => [
    { stat: 'elation', value: first, need: { stat, min } },
    { stat: 'elation', value: more, most: Math.round(last / each), per: { stat, each, from: min } }
  ]
const fromAtk = ([from, each, more, last]: number[]): Gift[] => [
  {
    stat: 'elation',
    value: more,
    most: Math.round(last / more),
    per: { stat: 'atk', each, from }
  }
]

/** Texts of the Path of Elation written each in its own way: what they give, from the numbers of the game. */
export const ELATION_TEXTS: Record<
  string,
  { numbers: number; gives: (p: number[]) => Gift[]; first?: true }
> = {
  '1501101': { numbers: 4, gives: fromAtk },
  '8009101': { numbers: 4, gives: fromAtk },
  '8010101': { numbers: 4, gives: fromAtk },
  '1502101': { numbers: 5, gives: beyond('spd') },
  '1506101': { numbers: 5, gives: beyond('spd') },
  '1513101': { numbers: 5, gives: beyond('spd') },
  '1503101': {
    numbers: 6,
    gives: (p) => [...beyond('def')(p), { stat: 'heal', value: p[5], of: 'elation' }]
  },
  // for each point of Punchline
  '1501103': {
    numbers: 2,
    gives: ([each, last]) => [{ stat: 'cd', value: each, most: Math.round(last / each) }]
  },
  '1511103': {
    numbers: 5,
    gives: ([low, high, first, whole]) => [
      { stat: 'elation', value: first, need: { stat: 'spd', min: low } },
      { stat: 'elation', value: whole - first, need: { stat: 'spd', min: high } }
    ]
  },
  // with another Elation character in the team
  '1513102': {
    numbers: 5,
    gives: (p) => [{ stat: 'elation', value: p[0] + p[4] }]
  },
  '150504': { numbers: 8, gives: (p) => [{ stat: 'elation', value: p[4], of: 'cd' }] },
  // "Hidden MMR": 120 of it, and what goes beyond 100% CRIT Rate becomes CRIT DMG
  '150604': {
    numbers: 6,
    gives: (p) => [{ stat: 'cr', value: p[3], most: p[0] + p[1], start: 120, over: p[5] / p[3] }]
  },
  // the Path that ascends, with Aeon ★ Aha in the team
  '150129': {
    numbers: 5,
    first: true,
    gives: (p) => [
      { stat: 'final', value: p[4], moves: ['150120'] },
      { stat: 'shred', value: p[0] }
    ]
  },
  '150229': {
    numbers: 4,
    first: true,
    gives: (p) => [{ stat: 'final', value: p[0], moves: ['150204'] }]
  },
  '150529': {
    numbers: 4,
    first: true,
    gives: (p) => [
      { stat: 'final', value: p[0], moves: ['150503'] },
      { stat: 'shred', value: p[1] }
    ]
  },
  '150629': { numbers: 3, first: true, gives: (p) => [{ stat: 'cd', value: p[2] }] },
  '151129': {
    numbers: 3,
    first: true,
    gives: (p) => [
      { stat: 'cr', value: p[2] },
      { stat: 'shred', value: p[1] }
    ]
  },
  '151329': { numbers: 4, first: true, gives: (p) => [{ stat: 'spdP', value: p[1] }] },
  '800929': { numbers: 3, first: true, gives: (p) => [{ stat: 'cd', value: p[0] }] },
  '801029': { numbers: 3, first: true, gives: (p) => [{ stat: 'cd', value: p[0] }] }
}

const times = (h: BenchHit, n: number): BenchHit => ({ ...h, times: [n] })
/** On the main enemy and on the two beside it. */
const blast = (h: BenchHit): BenchHit[] => [
  { ...h, to: 'one' },
  { ...h, to: 'near' }
]

/** Of the Ultimate of Evanescia against one enemy, two, or more. */
const BOUNCES = [9, 7, 6]
const of = (stat: 'atk' | 'elation', to: BenchHit['to'], values: number[]): BenchHit => ({
  values,
  of: stat,
  to,
  ...(stat === 'elation' && { kind: 'elation' })
})

/**
 * Elation DMG a text adds to other moves, by their id. Each is for the number of hits it was written for, and is not
 * used if the game changes the text.
 */
export const ELATION_ADDS: Record<
  string,
  { hits: number; to: (h: BenchHit[], params: number[][]) => Record<string, BenchHit[]> }
> = {
  // with 15 "Engagement Farming"
  '150104': {
    hits: 4,
    to: ([main, near, each, ult]) => ({
      '150108': [main, near, times(each, 15)],
      '150103': [ult]
    })
  },
  '150109': {
    hits: 0,
    to: (_, p) => ({
      '150108': [
        of(
          'atk',
          'one',
          p.map((x) => x[3] * 15)
        ),
        of(
          'atk',
          'near',
          p.map((x) => x[4] * 15)
        )
      ]
    })
  },
  // the Master of March 7th is of a Path that deals damage
  '122402': {
    hits: 0,
    to: (_, p) => {
      const hit: BenchHit = {
        ...of(
          'atk',
          'one',
          p.map((x) => x[1])
        ),
        kind: 'extra'
      }
      return { '122401': [hit], '122408': [times(hit, 4.176)] }
    }
  },
  '150504': {
    hits: 5,
    to: ([, skill, all, bounce, fox]) => ({
      '150502': blast(skill),
      '150503': [
        { ...all, least: 480 },
        { ...bounce, to: 'random', crowd: BOUNCES, least: 480 }
      ],
      '150504': [{ ...fox, to: 'all' }]
    })
  },
  '150604': {
    hits: 1,
    to: ([h]) => ({
      '150601': [{ ...h, to: 'one' }],
      '150602': [{ ...h, to: 'all' }],
      '150608': [{ ...h, to: 'all' }]
    })
  },
  // three "Top Loot Box" in each Enhanced Basic ATK
  '150603': { hits: 1, to: ([h]) => ({ '150603': [h], '150608': [times(h, 3)] }) },
  '151304': { hits: 2, to: ([skill, ult]) => ({ '151302': [skill], '151303': [ult] }) },
  '800904': { hits: 1, to: ([h]) => ({ '800902': [h] }) },
  '801004': { hits: 1, to: ([h]) => ({ '801002': [h] }) }
}

/** Moves whose own hits say less than what they deal. */
export const ELATION_HITS: Record<
  string,
  { hits: number; fix: (h: BenchHit[], params: number[][]) => BenchHit[] }
> = {
  '150503': { hits: 2, fix: ([a, b]) => [a, { ...b, times: undefined, crowd: BOUNCES }] },
  // with three characters of the Path in the team
  '150320': {
    hits: 0,
    fix: (_, p) => [
      of(
        'elation',
        'one',
        p.map((x) => x[2])
      )
    ]
  },
  // Elation DMG at the same multiplier
  '150608': {
    hits: 2,
    fix: (h) =>
      h.map((x) => ({
        ...x,
        of: 'elation' as const,
        kind: 'elation' as const,
        to: 'split' as const
      }))
  },
  // with 20 "Fervor"
  '151321': { hits: 3, fix: ([a, b, c]) => [a, b, times(c, 20)] },
  '150308': { hits: 2, fix: ([a, b]) => [a, { ...b, to: 'all' }] },
  // set off by "Fervor", with an amount of Punchline that does not change
  '151320': { hits: 2, fix: (h) => h.map((x) => ({ ...x, points: 20 })) },
  '151120': { hits: 1, fix: ([h]) => [{ ...h, to: 'all' }] }
}
