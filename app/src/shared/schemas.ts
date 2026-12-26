import { COSTS_VERSION } from './costs'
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
  'account',
  'farming',
  'materials',
  'stages',
  'squads',
  'videos',
  'skills',
  'costs'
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
  note: z.array(z.string()).optional()
})

export const TierListSchema = z.object({
  game: GameIdSchema.optional(),
  source: z.string(),
  sourceUrl: z.string(),
  sourceUpdated: z.string().optional(),
  version: z.string().optional(),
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

export const StatSchema = z.object({ field: z.string(), name: z.string(), display: z.string() })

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
    .object({ name: z.string(), level: z.number(), rank: z.number(), icon: z.string() })
    .nullable(),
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
