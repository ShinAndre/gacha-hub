import { z } from 'zod'

export const GameIdSchema = z.enum(['hsr', 'zzz', 'ak', 'ef', 'bd2', 'sp', 'czn'])
export const SourceKindSchema = z.enum(['characters', 'tier', 'build', 'codes', 'account'])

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
  icon: z.string(),
  art: z.string(),
  card: z.string().optional(),
  portrait: z.string().optional(),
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
