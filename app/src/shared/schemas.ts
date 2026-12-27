import {
  BENCH_KINDS,
  BENCH_LEVELS,
  BENCH_SLOTS,
  BENCH_START_LEVELS,
  BENCH_STATS,
  BENCH_TOTALS,
  BENCH_VERSION,
  type Bench,
  type BenchBuild
} from './bench'
import { COSTS_VERSION } from './costs'
import {
  FGO_BENCH_VERSION,
  FGO_CARDS,
  FGO_STATS,
  FGO_TEAM,
  FGO_TURN,
  type FgoBench,
  type FgoBuild
} from './fgo-bench'
import { z } from 'zod'
import { isAddedId } from './added-id'
import type { AddedGameId, GameId } from './types'

export const AddedGameIdSchema = z.custom<AddedGameId>(isAddedId)
export const GameIdSchema: z.ZodType<GameId, GameId> = z.union([
  z.enum(['hsr', 'zzz', 'ak', 'ef', 'lc', 'sp', 'czn', 'ww', 'op', 'fgo']),
  AddedGameIdSchema
])
export const SourceKindSchema = z.enum([
  'characters',
  'tier',
  'build',
  'codes',
  'banners',
  'account',
  'farming',
  'materials',
  'stages',
  'squads',
  'videos',
  'skills',
  'costs',
  'bench'
])

export const SourceStateSchema = z.object({
  providerId: z.string(),
  kind: SourceKindSchema,
  label: z.string(),
  state: z.enum(['fresh', 'saved', 'error']),
  fetchedAt: z.string().optional(),
  error: z.string().optional(),
  errorCode: z.enum(['not-found', 'refused', 'layout', 'disabled', 'unreachable']).optional()
})

// The type is what zod infers from `data`.
// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
export const CachedSchema = <T extends z.ZodType>(data: T) =>
  z.object({
    providerId: z.string(),
    sourceUrl: z.string(),
    fetchedAt: z.string(),
    data
  })

export const CharacterSchema = z.object({
  id: z.string(),
  game: GameIdSchema,
  name: z.string(),
  rarity: z.number(),
  element: z.string().optional(),
  path: z.string().optional(),
  role: z.string().optional(),
  icon: z.string(),
  art: z.string(),
  card: z.string().optional(),
  portrait: z.string().optional(),
  looks: z.array(z.object({ name: z.string(), picture: z.string(), small: z.string() })).optional(),
  aliases: z.array(z.string()).optional()
})
export const CharacterListSchema = z.array(CharacterSchema).min(1)

const TierLabelSchema = z.string().regex(/\S/, 'empty tier label')

export const TierEntrySchema = z.object({
  characterId: z.string().nullable(),
  sourceName: z.string(),
  sourceIcon: z.string().optional(),
  tier: TierLabelSchema,
  role: z.string().optional(),
  note: z.array(z.string()).optional(),
  doubt: z.string().optional()
})

export const TierListSchema = z.object({
  game: GameIdSchema.optional(),
  source: z.string(),
  sourceUrl: z.string(),
  sourceUpdated: z.string().optional(),
  version: z.string().optional(),
  experimental: z
    .object({
      about: z.array(z.string()),
      basis: z.string(),
      checks: z.array(z.string()).optional()
    })
    .optional(),
  modes: z
    .array(
      z.object({
        mode: z.string(),
        tiers: z.array(TierLabelSchema),
        entries: z.array(TierEntrySchema).min(1)
      })
    )
    .min(1)
})

const BuildFieldSchema = z.object({ label: z.string(), values: z.array(z.string()) })

export const BuildVariantSchema = z.object({
  name: z.string(),
  weapons: z.array(z.string()),
  sets: z.array(z.string()),
  planars: z.array(z.string()),
  mainStats: z.record(z.string(), z.string()),
  subStats: z.array(z.string()),
  fields: z.array(BuildFieldSchema).optional()
})

export const BuildSchema = z.object({
  characterId: z.string(),
  source: z.string(),
  sourceUrl: z.string(),
  weapons: z.array(z.string()),
  sets: z.array(z.string()),
  planars: z.array(z.string()),
  mainStats: z.record(z.string(), z.string()),
  subStats: z.array(z.string()),
  variants: z.array(BuildVariantSchema),
  fields: z.array(BuildFieldSchema).optional(),
  skillPriority: z.string().nullable(),
  teams: z.array(z.object({ name: z.string(), members: z.array(z.string()) })),
  summary: z.string(),
  sourceUpdated: z.string().optional()
})

/** Builds cached before `variants` existed: buildVariants() makes one from the other fields. */
export const CachedBuildSchema = BuildSchema.extend({
  variants: z.array(BuildVariantSchema).default([])
})

export const CodeSchema = z.object({
  code: z.string(),
  rewards: z.string(),
  status: z.enum(['active', 'uncertain']),
  seenActiveIn: z.array(z.string()),
  seenExpiredIn: z.array(z.string()),
  lastSeen: z.string(),
  expires: z.string().optional()
})

export const StatSchema = z.object({
  field: z.string(),
  name: z.string(),
  display: z.string(),
  value: z.number().optional()
})

export const ShowcaseCharacterSchema = z.object({
  id: z.string(),
  name: z.string(),
  level: z.number(),
  rank: z.number(),
  element: z.object({ name: z.string(), color: z.string() }),
  path: z.string(),
  icon: z.string(),
  preview: z.string(),
  portrait: z.string(),
  lightCone: z
    .object({
      name: z.string(),
      level: z.number(),
      rank: z.number(),
      icon: z.string(),
      ascension: z.number().optional()
    })
    .nullable(),
  ascension: z.number().optional(),
  traces: z.record(z.string(), z.number()).optional(),
  relics: z.array(
    z.object({
      name: z.string(),
      level: z.number(),
      icon: z.string(),
      main: StatSchema,
      subs: z.array(StatSchema)
    })
  ),
  sets: z.array(z.object({ name: z.string(), num: z.number() })),
  finalStats: z.array(StatSchema),
  skills: z.array(z.object({ name: z.string(), level: z.number(), max: z.number() }))
})

export const ShowcaseSchema = z.object({
  game: GameIdSchema,
  uid: z.string(),
  nickname: z.string(),
  level: z.number(),
  characters: z.array(ShowcaseCharacterSchema)
})

/** address of the build page by the name of the character */
export const BuildIndexSchema = z.record(z.string(), z.string())

export const CodeReportSchema = z.object({
  source: z.string(),
  active: z.array(
    z.object({ code: z.string(), rewards: z.string(), expires: z.string().optional() })
  ),
  expired: z.array(z.string()),
  sourceUpdated: z.string().optional(),
  retired: z.boolean().optional()
})

const bannerSkill = z.object({ name: z.string(), kind: z.string().optional(), text: z.string() })
export const BannerReportSchema = z.object({
  source: z.string(),
  official: z.boolean().optional(),
  sourceUpdated: z.string().optional(),
  banners: z.array(
    z.object({
      people: z.array(
        z.object({
          name: z.string(),
          picture: z.string().optional(),
          skills: z.array(bannerSkill).optional()
        })
      ),
      title: z.string().optional(),
      start: z.string().optional(),
      end: z.string().optional(),
      rerun: z.boolean().optional(),
      also: z.array(z.string()).optional(),
      pictures: z.array(z.string()).optional(),
      link: z.string().optional()
    })
  ),
  past: z.array(z.string()),
  announced: z.array(
    z.object({
      name: z.string(),
      on: z.string().optional(),
      expected: z.string().optional(),
      version: z.string().optional(),
      facts: z.string().optional(),
      link: z.string(),
      picture: z.string().optional(),
      words: z.string().optional()
    })
  )
})

export const FarmingGuideSchema = z.object({
  source: z.string(),
  pages: z
    .array(
      z.object({
        title: z.string(),
        topic: z.enum(['premium', 'resources', 'routine']),
        url: z.string(),
        picture: z.string().optional(),
        sourceUpdated: z.string().optional(),
        readAt: z.string().optional(),
        sections: z.array(
          z.object({
            title: z.string(),
            level: z.number(),
            text: z.string().optional(),
            list: z.array(z.string()).optional(),
            tables: z
              .array(z.object({ head: z.array(z.string()), rows: z.array(z.array(z.string())) }))
              .optional()
          })
        )
      })
    )
    .min(1)
})

export const MaterialGuideSchema = z.object({
  source: z.string(),
  items: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        tier: z.number(),
        stages: z
          .array(
            z.object({
              stageId: z.string(),
              code: z.string(),
              sanity: z.number(),
              rate: z.number().positive(),
              runs: z.number()
            })
          )
          .min(1)
      })
    )
    .min(1)
})

const StageSchema = z.object({
  id: z.string(),
  code: z.string(),
  name: z.string(),
  mode: z.enum(['Story', 'Standard', 'Adverse']).optional(),
  sanity: z.number(),
  level: z.string().optional(),
  boss: z.boolean().optional(),
  exp: z.number(),
  lmd: z.number(),
  description: z.string(),
  challenge: z.string().optional(),
  extreme: z.string().optional(),
  path: z.string(),
  drops: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(['first', 'regular', 'special', 'extra']),
      rate: z.string().optional()
    })
  )
})

const EnemyStatsSchema = z.object({
  hp: z.number(),
  atk: z.number(),
  def: z.number(),
  res: z.number()
})

export const StageIndexSchema = z.object({
  groups: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        label: z.string(),
        kind: z.enum(['campaign', 'event', 'annihilation', 'supplies']),
        runs: z.array(z.object({ start: z.string(), end: z.string() })).optional(),
        permanentFrom: z.string().optional(),
        days: z.array(z.number()).optional(),
        stages: z.array(StageSchema).min(1)
      })
    )
    .min(1),
  items: z.record(z.string(), z.object({ name: z.string(), icon: z.string() })),
  enemies: z.record(
    z.string(),
    z.object({
      name: z.string(),
      kind: z.enum(['normal', 'elite', 'boss']),
      flying: z.boolean().optional(),
      arts: z.boolean().optional(),
      notes: z.array(z.string()),
      levels: z.array(EnemyStatsSchema)
    })
  ),
  units: z.record(z.string(), z.object({ id: z.string(), name: z.string() }))
})

export const StageDetailSchema = z.object({
  enemies: z.array(
    z.object({
      id: z.string(),
      level: z.number(),
      count: z.number(),
      stats: EnemyStatsSchema.partial().optional()
    })
  ),
  limit: z.number(),
  life: z.number(),
  dp: z.number(),
  map: z.array(z.string()),
  routes: z.array(
    z.object({
      parts: z.array(z.array(z.tuple([z.number(), z.number()]))),
      flying: z.boolean().optional(),
      enemies: z.array(z.string())
    })
  ),
  arrivals: z.array(z.object({ id: z.string(), after: z.number() })).optional(),
  standard: z.boolean().optional()
})

const SquadUnitSchema = z.object({
  name: z.string(),
  skill: z.number().optional(),
  elite: z.number().optional(),
  level: z.number().optional()
})

export const SquadListSchema = z.array(
  z.object({
    id: z.number(),
    author: z.string(),
    likes: z.number(),
    dislikes: z.number(),
    uploaded: z.string(),
    challenge: z.enum(['no', 'also', 'only']),
    operators: z.array(SquadUnitSchema),
    choices: z.array(z.array(SquadUnitSchema)),
    groupNames: z.array(z.string()).optional()
  })
)

export const SquadStepsSchema = z.array(
  z.object({
    do: z.enum(['deploy', 'skill', 'retreat']),
    name: z.string(),
    at: z.tuple([z.number(), z.number()]).optional(),
    facing: z.string().optional(),
    kills: z.number().optional(),
    dp: z.number().optional()
  })
)

export const SkillBookSchema = z.object({
  source: z.string(),
  entries: z.array(
    z.object({
      name: z.string().min(1),
      url: z.string(),
      skills: z.array(
        z.object({
          name: z.string().min(1),
          type: z.string(),
          text: z.string(),
          icon: z.string().optional(),
          url: z.string().optional(),
          clips: z.array(z.object({ url: z.string(), note: z.string().optional() }))
        })
      ),
      character: z.string().optional(),
      videos: z
        .array(
          z.object({
            id: z.string().regex(/^[\w-]{11}$/),
            by: z.string(),
            official: z.boolean(),
            start: z.number().optional(),
            end: z.number().optional()
          })
        )
        .optional(),
      readAt: z.string().optional()
    })
  ),
  pages: z.object({ last: z.number(), absent: z.array(z.number()) }).optional()
})

const CostItemSchema = z.object({
  name: z.string().min(1),
  count: z.number().positive(),
  icon: z.string().optional()
})
export const CostsSchema = z.object({
  version: z.literal(COSTS_VERSION),
  characterId: z.string(),
  goal: z.string(),
  parts: z.array(
    z.object({
      name: z.string(),
      items: z.array(CostItemSchema).min(1),
      copies: z.literal(true).optional()
    })
  ),
  notes: z.array(z.string()),
  sources: z.array(z.object({ label: z.string(), url: z.string() })).min(1)
})

const benchStat = z.enum(BENCH_STATS)
const benchKind = z.enum(BENCH_KINDS)
const benchLevel = z.enum(BENCH_LEVELS)
const benchTotal = z.enum(BENCH_TOTALS)
const benchValues = z.array(z.number()).min(1)
const benchAdds = z.array(z.object({ stat: benchStat, value: z.number() }))
const benchText = z.object({
  text: z.string(),
  numbers: z.array(z.array(z.string())).optional()
})
const benchPart = z.object({
  adds: benchAdds,
  bonuses: z.array(
    benchText.extend({
      id: z.string(),
      stat: benchStat,
      values: benchValues,
      of: benchTotal.optional(),
      max: z.number().optional(),
      only: z.array(benchKind).optional(),
      moves: z.array(z.string()).optional(),
      hits: z.array(z.number()).optional(),
      crowd: benchValues.optional(),
      over: z.number().optional(),
      most: z.number(),
      start: z.number(),
      need: z.object({ stat: benchTotal, min: z.number() }).optional(),
      per: z.object({ stat: benchTotal, each: z.number(), from: z.number() }).optional()
    })
  ),
  left: z.array(benchText)
})
const benchNamed = benchPart.extend({ id: z.string(), name: z.string(), icon: z.string() })
const benchBase = z.object({ hp: z.number(), atk: z.number(), def: z.number() })
const benchGrowth = z.array(z.object({ base: benchBase, step: benchBase })).min(1)

/** What a character can be tested with. */
export const BenchSchema: z.ZodType<Bench> = z.object({
  version: z.literal(BENCH_VERSION),
  characterId: z.string(),
  element: z.string(),
  energy: z.number(),
  growth: benchGrowth,
  spd: z.number(),
  cr: z.number(),
  cd: z.number(),
  moves: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      kind: benchKind,
      type: z.string(),
      icon: z.string(),
      level: benchLevel,
      levels: z.number(),
      hits: z.array(
        z.object({
          values: benchValues,
          perBreak: benchValues.optional(),
          perElation: benchValues.optional(),
          of: z.enum(['atk', 'hp', 'def', 'break', 'elation']),
          to: z.enum(['one', 'near', 'all', 'others', 'random', 'split']),
          times: benchValues.optional(),
          kind: z.enum(['dot', 'extra', 'break', 'elation']).optional(),
          level: benchLevel.optional(),
          points: z.number().optional(),
          least: z.number().optional(),
          crowd: benchValues.optional(),
          memo: z.literal(true).optional()
        })
      ),
      uses: z.number().optional()
    })
  ),
  memo: z.object({ hp: benchValues, plus: benchValues }).optional(),
  elation: z.object({ punchline: z.number(), banger: z.number() }).optional(),
  points: z.array(z.object({ id: z.string(), level: benchLevel })),
  talents: z.array(benchNamed.omit({ adds: true }).extend({ level: benchLevel })),
  traces: z.array(benchNamed),
  eidolons: z.array(
    benchNamed.extend({ raises: z.array(z.object({ level: benchLevel, by: z.number() })) })
  ),
  cones: z.array(
    benchNamed.extend({ rarity: z.number(), growth: benchGrowth, adds: z.array(benchAdds).min(1) })
  ),
  sets: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      icon: z.string(),
      planar: z.boolean(),
      two: benchPart,
      four: benchPart.optional()
    })
  ),
  mains: z.record(
    z.enum(BENCH_SLOTS),
    z
      .array(
        z.object({
          field: z.string(),
          add: z.object({ stat: benchStat, value: z.number() }).optional(),
          value: z.number()
        })
      )
      .min(1)
  ),
  subs: z.array(
    z.object({ field: z.string(), stat: benchStat, best: z.number(), middle: z.number() })
  ),
  sources: z.array(z.object({ label: z.string(), url: z.string() })).min(1)
})

const amount = z.number().min(0).max(100_000)
const amounts = z.record(z.string(), amount)
export const BenchBuildSchema: z.ZodType<BenchBuild> = z.object({
  level: z.number().int().min(1).max(80),
  ascension: z.number().int().min(0).max(6).optional(),
  cone: z.string(),
  coneLevel: z.number().int().min(1).max(80),
  coneAscension: z.number().int().min(0).max(6).optional(),
  rank: z.number().int().min(1).max(5),
  eidolon: z.number().int().min(0).max(6),
  // a build saved before a level was there has its first value
  levels: z.preprocess(
    (v) => (typeof v === 'object' ? { ...BENCH_START_LEVELS, ...v } : v),
    z.record(benchLevel, z.number().int().min(1).max(15))
  ),
  locked: z.array(z.string()),
  sets: z.array(z.string()).length(2),
  planar: z.string(),
  mains: z.record(z.enum(BENCH_SLOTS), z.string()),
  mainValues: z.partialRecord(z.enum(BENCH_SLOTS), amount),
  subs: amounts,
  counts: amounts,
  uses: amounts,
  turns: z.number().int().min(1).max(20),
  enemies: z.number().int().min(1).max(5),
  enemyLevel: z.number().int().min(1).max(120),
  weak: z.boolean(),
  broken: z.boolean(),
  toughness: z.number().min(1).max(1000),
  punchline: z.number().min(0).max(9999).optional(),
  banger: z.number().min(0).max(9999).optional(),
  team: z.partialRecord(benchStat, amount)
})
/** The two builds of a character that are compared. */
export const BenchPairSchema = z.object({ a: BenchBuildSchema, b: BenchBuildSchema })

const fgoCard = z.enum(FGO_CARDS)
const fgoTable = z.array(z.array(z.number()).min(1)).min(1)
const fgoTraits = { traits: z.array(z.string()).min(1), all: z.boolean().optional() }
const fgoSource = z.object({
  id: z.string(),
  name: z.string(),
  text: z.string(),
  effects: z.array(
    z.object({
      id: z.string(),
      stat: z.enum(FGO_STATS),
      values: fgoTable,
      cards: z.array(fgoCard).optional(),
      part: z.enum(['np', 'face']).optional(),
      vs: z.object(fgoTraits).optional(),
      when: z.string().optional(),
      chance: z.number().optional(),
      pick: z.number().optional(),
      before: z.boolean().optional(),
      turns: z.number().optional()
    })
  ),
  left: z.array(z.string())
})
const fgoSlot = fgoSource.extend({ slot: z.number() })
const fgoByCard = <T extends z.ZodType>(
  of: T
): z.ZodObject<Record<(typeof FGO_CARDS)[number], T>> =>
  z.object({ buster: of, arts: of, quick: of, extra: of })
const numbers = z.array(z.number()).min(1)

/** What a Servant can be tested with. */
export const FgoBenchSchema: z.ZodType<FgoBench> = z.object({
  version: z.literal(FGO_BENCH_VERSION),
  characterId: z.string(),
  className: z.string(),
  attribute: z.string(),
  rarity: z.number(),
  lvMax: z.number(),
  atk: numbers,
  hp: numbers,
  deck: z.array(fgoCard),
  hits: fgoByCard(numbers),
  gain: fgoByCard(numbers),
  classRate: z.number(),
  classes: z.record(z.string(), z.number()),
  attributes: z.record(z.string(), z.number()),
  rules: z.object({
    cards: fgoByCard(z.object({ atk: numbers, np: numbers })),
    firstBuster: z.number(),
    firstArts: z.number(),
    rate: z.number(),
    crit: z.number(),
    critNp: z.number(),
    busterChain: z.number(),
    artsChain: z.number(),
    extraSame: z.number(),
    extra: z.number(),
    low: z.number(),
    high: z.number()
  }),
  skills: z.array(z.array(fgoSlot).min(1)),
  passives: z.array(fgoSource),
  appends: z.array(fgoSlot),
  nps: z.array(
    fgoSource.extend({
      card: fgoCard,
      version: z.number(),
      gain: numbers,
      hits: z.array(z.number()),
      damage: z
        .object({
          all: z.boolean(),
          values: fgoTable,
          extra: z.object({ ...fgoTraits, values: numbers }).optional(),
          each: z
            .object({ name: z.string(), base: z.number(), by: z.number(), most: z.number() })
            .optional(),
          lowHp: fgoTable.optional()
        })
        .optional()
    })
  ),
  ces: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      icon: z.string(),
      rarity: z.number(),
      levels: z.number(),
      atk: z.number(),
      hp: z.number(),
      normal: fgoSource,
      max: fgoSource
    })
  ),
  growths: z.array(numbers),
  sources: z.array(z.object({ label: z.string(), url: z.string() })).min(1)
})

const level = (top: number, from = 0): z.ZodNumber => z.number().int().min(from).max(top)
/** A build to try, as it is saved. */
export const FgoBuildSchema: z.ZodType<FgoBuild> = z.object({
  level: level(120, 1),
  fouAtk: level(2000),
  fouHp: level(2000),
  ce: z.string(),
  ceLevel: level(100, 1),
  ceMax: z.boolean(),
  np: z.string(),
  npLevel: level(5, 1),
  overcharge: level(5, 1),
  skills: z.array(level(10)),
  versions: z.array(level(20)),
  picks: z.array(level(20)),
  appends: z.array(level(10)),
  on: z.record(z.string(), z.boolean()),
  turn: z.array(z.enum(FGO_TURN)).length(3),
  critChance: z.number().min(0).max(1),
  enemyClass: z.string(),
  enemyAttribute: z.string(),
  enemyTraits: z.array(z.string()),
  enemies: level(6, 1),
  count: level(100),
  hpLeft: z.number().min(0).max(1),
  team: z.partialRecord(z.enum(FGO_TEAM), z.number())
})
export const FgoPairSchema = z.object({ a: FgoBuildSchema, b: FgoBuildSchema })
